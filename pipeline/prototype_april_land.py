"""PROTOTYPE, throwaway. April snow over all the land, as tiles that pass for elevation.

uv run python prototype_april_land.py ../web/public/data

Each pixel's "metres" are ten times the percentage of clear April observations with snow, 0 to 1000.
"""

import sys
import warnings
from collections import Counter
from pathlib import Path

import numpy as np
import rasterio

from ski_pipeline.modis import NO_SNOW, SNOW, april_tiles
from ski_pipeline.snow_cover import TILE_CELLS, SnowCover, cells

warnings.filterwarnings("ignore")
out = Path(sys.argv[1]) / "prototype-april-land"
cache = Path(sys.argv[1]).parent.parent / "node_modules" / ".prototype-april-land.npz"
TOP_ZOOM, LOW_ZOOM, SIZE = 7, 2, 512
WEST, SOUTH, EAST, NORTH = -12, 35, 45, 71

tiles = {
    (c // TILE_CELLS, r // TILE_CELLS) for r, c in SnowCover.read(Path("snow-cover.csv")).counts
}
if cache.exists():
    share = {tuple(map(int, k.split("_"))): v for k, v in np.load(cache).items()}
else:
    snow = {t: np.zeros((TILE_CELLS, TILE_CELLS), np.uint8) for t in tiles}
    clear = {t: np.zeros((TILE_CELLS, TILE_CELLS), np.uint8) for t in tiles}
    done: Counter[tuple[int, int]] = Counter()
    for tile, image in april_tiles(tiles):
        snow[tile] += image == SNOW
        clear[tile] += (image == SNOW) | (image == NO_SNOW)
        done[tile] += 1
        if done.total() % 40 == 0:
            print(done.total(), "files", flush=True)
    share = {
        t: np.where(clear[t] > 0, snow[t] / np.maximum(clear[t], 1), np.nan).astype(np.float32)
        for t in tiles
    }
    cache.parent.mkdir(exist_ok=True)
    np.savez_compressed(cache, **{f"{h}_{v}": a for (h, v), a in share.items()})


def tile_at(lon: float, lat: float, z: int) -> tuple[int, int]:
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2
    return int((lon + 180) / 360 * 2**z), int(y * 2**z)


def write(z: int, x: int, y: int, values: np.ndarray) -> None:
    path = out / str(z) / str(x) / f"{y}.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    v = np.round(np.nan_to_num(values) * 1000) + 32768
    rgb = np.stack([v // 256, v % 256, (v % 1) * 256]).astype(np.uint8)
    with rasterio.open(path, "w", "PNG", SIZE, SIZE, 3, dtype="uint8") as image:
        image.write(rgb)
    path.with_suffix(".png.aux.xml").unlink(missing_ok=True)


level: dict[tuple[int, int], np.ndarray] = {}
(x0, y0), (x1, y1) = tile_at(WEST, NORTH, TOP_ZOOM), tile_at(EAST, SOUTH, TOP_ZOOM)
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        px = (x + (np.arange(SIZE) + 0.5) / SIZE) / 2**TOP_ZOOM * 360 - 180
        py = (y + (np.arange(SIZE) + 0.5) / SIZE) / 2**TOP_ZOOM
        lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * py))))
        lons, lats = np.meshgrid(px, lat)
        rc = cells(np.column_stack((lons.ravel(), lats.ravel())))
        v = np.full(len(rc), np.nan, np.float32)
        for (th, tv), a in share.items():
            here = (rc[:, 0] // TILE_CELLS == tv) & (rc[:, 1] // TILE_CELLS == th)
            v[here] = a[rc[here, 0] % TILE_CELLS, rc[here, 1] % TILE_CELLS]
        level[x, y] = v.reshape(SIZE, SIZE)

for z in range(TOP_ZOOM, LOW_ZOOM - 1, -1):
    for (x, y), v in level.items():
        write(z, x, y, v)
    parents: dict[tuple[int, int], np.ndarray] = {}
    half = SIZE // 2
    for (x, y), v in level.items():
        small = np.nanmean(v.reshape(half, 2, half, 2), axis=(1, 3))
        parent = parents.setdefault((x // 2, y // 2), np.full((SIZE, SIZE), np.nan, np.float32))
        parent[(y % 2) * half : (y % 2 + 1) * half, (x % 2) * half : (x % 2 + 1) * half] = small
    level = parents
print(sum(1 for _ in out.rglob("*.png")), "tiles")
