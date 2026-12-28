"""Counts April snow in MODIS/Terra 8-day snow cover, read from Microsoft Planetary Computer."""

import json
import re
import time
import urllib.request
from collections import defaultdict
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from http.client import HTTPException
from typing import Any

import numpy as np
from numpy.typing import NDArray
from rasterio.io import MemoryFile

from ski_pipeline.snow_cover import TILE_CELLS, Cell, SnowCover

API = "https://planetarycomputer.microsoft.com/api"
COLLECTION = "modis-10A2-061"
ASSET = "Maximum_Snow_Extent"
# The snow bands in config.toml were fitted on these Aprils, so changing them means refitting.
APRILS = range(2010, 2020)
EUROPE = [-25, 34, 45, 72]
ITEM_ID = re.compile(r"MOD10A2\.A(\d{7})\.h(\d{2})v(\d{2})\.")
SNOW, NO_SNOW = 200, 25
WORKERS = 16
ATTEMPTS = 4
TIMEOUT_S = 60
RETRY_WAIT_S = 5

Tile = tuple[int, int]


def _get(request: str | urllib.request.Request) -> bytes:
    for attempt in range(1, ATTEMPTS + 1):
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
                return response.read()
        except (OSError, HTTPException) as error:
            if attempt == ATTEMPTS:
                url = request if isinstance(request, str) else request.full_url
                # Without the query, which can hold an access token.
                raise OSError(f"{url.partition('?')[0]}: {error}") from error
            time.sleep(RETRY_WAIT_S * attempt)
    raise AssertionError("unreachable")


def _composites() -> set[str]:
    """Year and day of year of every composite starting in an April of APRILS."""
    # Composites start on 1 January and every 8 days after.
    starts = (date(year, 1, 1) + timedelta(days) for year in APRILS for days in range(0, 365, 8))
    return {f"{start:%Y%j}" for start in starts if start.month == 4}


def _search(year: int) -> Iterator[dict[str, Any]]:
    url: str | None = f"{API}/stac/v1/search"
    body: dict[str, Any] = {
        "collections": [COLLECTION],
        "datetime": f"{year}-04-01/{year}-04-30",
        "bbox": EUROPE,
        "limit": 500,
    }
    while url:
        headers = {"Content-Type": "application/json"}
        page = json.loads(
            _get(urllib.request.Request(url, json.dumps(body).encode(), headers=headers))
        )
        yield from page["features"]
        following = next((link for link in page["links"] if link["rel"] == "next"), None)
        url = following["href"] if following else None
        body = following.get("body", body) if following else body


def _april_urls(tiles: set[Tile]) -> list[tuple[Tile, str]]:
    """Files of the composites starting in April. Fails unless every tile has every composite."""
    composites = _composites()
    urls: dict[Tile, dict[str, str]] = defaultdict(dict)
    for year in APRILS:
        for item in _search(year):
            # Leaves out Aqua, whose ids start with MYD.
            match = ITEM_ID.match(item["id"])
            if not match or match[1] not in composites:
                continue
            tile = (int(match[2]), int(match[3]))
            if tile in tiles:
                urls[tile][match[1]] = item["assets"][ASSET]["href"]
    for h, v in sorted(tiles):
        missing = composites - urls[h, v].keys()
        if missing:
            raise ValueError(f"tile h{h:02d}v{v:02d} lacks composites {', '.join(sorted(missing))}")
    return [(tile, url) for tile, by_date in urls.items() for url in by_date.values()]


def _read(url: str) -> NDArray[np.uint8]:
    with MemoryFile(_get(url)) as memory, memory.open() as image:
        values = image.read(1)
    if values.shape != (TILE_CELLS, TILE_CELLS):
        raise ValueError(f"unexpected image size {values.shape}")
    return values


def april_tiles(tiles: set[Tile]) -> Iterator[tuple[Tile, NDArray[np.uint8]]]:
    urls = _april_urls(tiles)
    # The files' container has its own token; the one for the collection doesn't open it.
    host, container = urls[0][1].removeprefix("https://").split("/")[:2]
    account = host.partition(".")[0]
    token = json.loads(_get(f"{API}/sas/v1/token/{account}/{container}"))["token"]
    with ThreadPoolExecutor(WORKERS) as pool:
        images = pool.map(lambda entry: _read(f"{entry[1]}?{token}"), urls)
        yield from zip((tile for tile, _ in urls), images, strict=True)


def april_snow_cover(wanted: NDArray[np.int64]) -> SnowCover:
    """April cover of the given grid rows and columns. Cells never seen clearly are left out."""
    by_tile: dict[Tile, list[Cell]] = defaultdict(list)
    for row, col in np.unique(wanted, axis=0).tolist():
        by_tile[col // TILE_CELLS, row // TILE_CELLS].append((row, col))
    snow = {tile: np.zeros(len(found), dtype=np.int64) for tile, found in by_tile.items()}
    no_snow = {tile: np.zeros(len(found), dtype=np.int64) for tile, found in by_tile.items()}
    inside = {tile: np.asarray(found) % TILE_CELLS for tile, found in by_tile.items()}
    for tile, image in april_tiles(set(by_tile)):
        values = image[inside[tile][:, 0], inside[tile][:, 1]]
        snow[tile] += values == SNOW
        no_snow[tile] += values == NO_SNOW
    return SnowCover(
        {
            cell: (int(with_snow), int(without))
            for tile, found in by_tile.items()
            for cell, with_snow, without in zip(found, snow[tile], no_snow[tile], strict=True)
            if with_snow + without
        }
    )


def april_land_share(tiles: set[Tile]) -> dict[Tile, NDArray[np.float32]]:
    """Share of clear April observations with snow in each cell of the tiles, NaN if never clear."""
    snow = {tile: np.zeros((TILE_CELLS, TILE_CELLS), dtype=np.uint16) for tile in tiles}
    clear = {tile: np.zeros((TILE_CELLS, TILE_CELLS), dtype=np.uint16) for tile in tiles}
    for tile, image in april_tiles(tiles):
        snow[tile] += image == SNOW
        clear[tile] += (image == SNOW) | (image == NO_SNOW)
    with np.errstate(invalid="ignore", divide="ignore"):
        return {tile: (snow[tile] / clear[tile]).astype(np.float32) for tile in tiles}
