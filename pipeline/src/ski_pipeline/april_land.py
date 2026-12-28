"""Map tiles of how often all the land, not just the pistes, had snow in April.

Each tile is a terrarium-encoded elevation PNG whose "metres" are ten times the percentage of clear
April observations with snow, so MapLibre can recolour it live like the altitude tiles. Percentages
are whole, rounded down, and 0 below the lowest share the app offers. With so few values the PNGs
can be palette images, a third the size of RGB ones.
"""

import tomllib
import warnings
from collections.abc import Generator, Iterator
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from numpy.typing import NDArray
from rasterio.errors import NotGeoreferencedWarning
from rasterio.io import MemoryFile

from ski_pipeline.snow_cover import TILE_CELLS, SnowCover, cells, centres
from ski_pipeline.stats import APRIL_SNOW_SHARES

TILE_PX = 512
# Tiles reach this far past the outermost piste, so no area sits at their edge.
MARGIN_DEG = 1.0
MIN_PERCENT = APRIL_SNOW_SHARES[0]
TERRARIUM_OFFSET_M = 32768
M_PER_PERCENT = 10
# Shares are ratios of counts below 100, so this only undoes float error, as in 0.9 * 100 = 89.99...
ROUNDING_SLACK = 1e-4
# Palette index n is the terrarium colour of n percent.
PALETTE = {
    n: ((n * M_PER_PERCENT + TERRARIUM_OFFSET_M) // 256, (n * M_PER_PERCENT) % 256, 0)
    for n in range(101)
}

# A MODIS tile as (h, v), and a web map tile as (x, y) at some zoom.
ModisTile = tuple[int, int]
MapTile = tuple[int, int]
Share = dict[ModisTile, NDArray[np.float32]]
Bounds = tuple[float, float, float, float]
# A tile's zoom, x and y, and its PNG.
Made = tuple[tuple[int, int, int], bytes]


@dataclass(frozen=True)
class AprilLandConfig:
    min_zoom: int
    max_zoom: int
    max_mb: float


def load_april_land_config(path: Path) -> AprilLandConfig:
    with path.open("rb") as f:
        raw = tomllib.load(f)["april_land"]
    config = AprilLandConfig(
        min_zoom=int(raw["min_zoom"]),
        max_zoom=int(raw["max_zoom"]),
        max_mb=float(raw["max_mb"]),
    )
    if not 0 <= config.min_zoom <= config.max_zoom:
        raise ValueError("april_land needs 0 <= min_zoom <= max_zoom")
    return config


def modis_tiles(cover: SnowCover) -> set[ModisTile]:
    """The MODIS tiles, as (h, v), that hold a piste."""
    return {(col // TILE_CELLS, row // TILE_CELLS) for row, col in cover.counts}


def extent(cover: SnowCover) -> Bounds:
    """West, south, east and north of the pistes' cells, plus MARGIN_DEG."""
    lonlat = centres(np.asarray(list(cover.counts), dtype=np.int64))
    (west, south), (east, north) = lonlat.min(axis=0), lonlat.max(axis=0)
    return west - MARGIN_DEG, south - MARGIN_DEG, east + MARGIN_DEG, north + MARGIN_DEG


def _tile_at(lon: float, lat: float, zoom: int) -> MapTile:
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2
    return int((lon + 180) / 360 * 2**zoom), int(y * 2**zoom)


def _pixel_lonlat(zoom: int, x: int, y: int) -> NDArray[np.float64]:
    steps = (np.arange(TILE_PX) + 0.5) / TILE_PX
    lons = (x + steps) / 2**zoom * 360 - 180
    lats = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + steps) / 2**zoom))))
    lon, lat = np.meshgrid(lons, lats)
    return np.column_stack((lon.ravel(), lat.ravel()))


def _sample(share: Share, zoom: int, x: int, y: int) -> NDArray[np.float32]:
    """Share at each pixel's centre, NaN where no MODIS tile was read or nothing was seen."""
    rc = cells(_pixel_lonlat(zoom, x, y))
    h, v = rc[:, 1] // TILE_CELLS, rc[:, 0] // TILE_CELLS
    values = np.full(len(rc), np.nan, dtype=np.float32)
    for th, tv in set(zip(h.tolist(), v.tolist(), strict=True)) & share.keys():
        here = (h == th) & (v == tv)
        values[here] = share[th, tv][rc[here, 0] % TILE_CELLS, rc[here, 1] % TILE_CELLS]
    return values.reshape(TILE_PX, TILE_PX)


def _merge(children: dict[MapTile, NDArray[np.float32]]) -> NDArray[np.float32]:
    """A tile from its children, keyed by (0 or 1, 0 or 1): each pixel the mean of the seen pixels
    among the four below it."""
    half = TILE_PX // 2
    total = np.zeros((TILE_PX, TILE_PX), dtype=np.float32)
    seen = np.zeros((TILE_PX, TILE_PX), dtype=np.float32)
    for (dx, dy), values in children.items():
        rows, cols = slice(dy * half, (dy + 1) * half), slice(dx * half, (dx + 1) * half)
        blocks = values.reshape(half, 2, half, 2)
        total[rows, cols] = np.nansum(blocks, (1, 3))
        seen[rows, cols] = (~np.isnan(blocks)).sum((1, 3))
    with np.errstate(invalid="ignore"):
        return total / seen


def percentages(values: NDArray[np.float32]) -> NDArray[np.uint8]:
    """Whole percentages rounded down, with those below MIN_PERCENT and unseen ones 0."""
    percent = np.floor(np.nan_to_num(values).astype(np.float64) * 100 + ROUNDING_SLACK)
    return np.where(percent >= MIN_PERCENT, percent, 0).astype(np.uint8)


def _png(percent: NDArray[np.uint8]) -> bytes:
    shape = {"width": TILE_PX, "height": TILE_PX, "count": 1, "dtype": "uint8"}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", NotGeoreferencedWarning)
        with MemoryFile() as memory:
            with memory.open(driver="PNG", zlevel=9, **shape) as image:
                image.write(percent, 1)
                image.write_colormap(1, PALETTE)
            return memory.read()


def tiles(share: Share, bounds: Bounds, config: AprilLandConfig) -> Iterator[Made]:
    """(zoom, x, y) and PNG of every tile over bounds from min_zoom to max_zoom.

    Works down from one min_zoom tile at a time, so only a few tiles are held at once.
    """
    west, south, east, north = bounds
    top = config.max_zoom
    (x0, y0), (x1, y1) = _tile_at(west, north, top), _tile_at(east, south, top)

    def made(zoom: int, x: int, y: int) -> Generator[Made, None, NDArray[np.float32] | None]:
        """Yields the tile and those below it, then returns its values, or None outside bounds."""
        if zoom == top:
            if not (x0 <= x <= x1 and y0 <= y <= y1):
                return None
            values = _sample(share, zoom, x, y)
        else:
            children: dict[MapTile, NDArray[np.float32]] = {}
            for dx in (0, 1):
                for dy in (0, 1):
                    child = yield from made(zoom + 1, 2 * x + dx, 2 * y + dy)
                    if child is not None:
                        children[dx, dy] = child
            if not children:
                return None
            values = _merge(children)
        yield (zoom, x, y), _png(percentages(values))
        return values

    shift = top - config.min_zoom
    for x in range(x0 >> shift, (x1 >> shift) + 1):
        for y in range(y0 >> shift, (y1 >> shift) + 1):
            yield from made(config.min_zoom, x, y)


def write_tiles(share: Share, bounds: Bounds, output: Path, config: AprilLandConfig) -> int:
    """Writes output/<zoom>/<x>/<y>.png and returns how many. Writes nothing over max_mb."""
    if output.exists() and any(output.iterdir()):
        raise ValueError(f"{output} is not empty; delete it first")
    made = dict(tiles(share, bounds, config))
    mb = sum(len(png) for png in made.values()) / 1e6
    if mb > config.max_mb:
        raise ValueError(f"tiles are {mb:.2f} MB, over april_land.max_mb = {config.max_mb}")
    for (zoom, x, y), png in made.items():
        path = output / str(zoom) / str(x) / f"{y}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(png)
    return len(made)
