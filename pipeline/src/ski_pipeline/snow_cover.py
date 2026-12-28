"""April snow cover by cell of the 500 m MODIS sinusoidal grid."""

import csv
from pathlib import Path
from typing import Self

import numpy as np
from numpy.typing import NDArray

EARTH_RADIUS_M = 6371007.181
TILE_CELLS = 2400
TILE_M = 1111950.5196666666
CELL_M = TILE_M / TILE_CELLS
GRID_LEFT_M = -18 * TILE_M
GRID_TOP_M = 9 * TILE_M
FIELDS = ("row", "col", "snow", "no_snow")

Cell = tuple[int, int]


def cells(lonlat: NDArray[np.float64]) -> NDArray[np.int64]:
    """Row and column, counted over the whole grid, of the cell holding each point."""
    lat = np.radians(lonlat[:, 1])
    x = EARTH_RADIUS_M * np.radians(lonlat[:, 0]) * np.cos(lat)
    y = EARTH_RADIUS_M * lat
    rows = np.floor((GRID_TOP_M - y) / CELL_M)
    cols = np.floor((x - GRID_LEFT_M) / CELL_M)
    return np.column_stack((rows, cols)).astype(np.int64)


def centres(rc: NDArray[np.int64]) -> NDArray[np.float64]:
    """Longitude and latitude of the centre of each cell, given as row and column."""
    y = GRID_TOP_M - (rc[:, 0] + 0.5) * CELL_M
    x = GRID_LEFT_M + (rc[:, 1] + 0.5) * CELL_M
    lat = y / EARTH_RADIUS_M
    return np.column_stack((np.degrees(x / (EARTH_RADIUS_M * np.cos(lat))), np.degrees(lat)))


class SnowCover:
    """How often each cell was seen with and without snow. Cloudy observations count as neither."""

    def __init__(self, counts: dict[Cell, tuple[int, int]]) -> None:
        self.counts = counts

    @classmethod
    def read(cls, path: Path) -> Self:
        with path.open(encoding="utf-8", newline="") as f:
            counts = {
                (int(r["row"]), int(r["col"])): (int(r["snow"]), int(r["no_snow"]))
                for r in csv.DictReader(f)
            }
        if not counts:
            raise ValueError(f"{path} has no cells")
        return cls(counts)

    def write(self, path: Path) -> None:
        with path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(FIELDS)
            writer.writerows((*cell, *seen) for cell, seen in sorted(self.counts.items()))

    def at(self, lonlat: NDArray[np.float64]) -> NDArray[np.int64]:
        """Snow and no-snow counts at each point, both 0 where the cell is missing."""
        found = [self.counts.get((row, col), (0, 0)) for row, col in cells(lonlat).tolist()]
        return np.asarray(found, dtype=np.int64).reshape(-1, 2)
