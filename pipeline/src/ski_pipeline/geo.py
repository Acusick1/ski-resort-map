import numpy as np
from numpy.typing import NDArray
from pyproj import Geod

GEOD = Geod(ellps="WGS84")


def line_km(lonlat: NDArray[np.float64]) -> float:
    return GEOD.line_length(lonlat[:, 0], lonlat[:, 1]) / 1000


def segment_midpoints(lonlat: NDArray[np.float64]) -> NDArray[np.float64]:
    return (lonlat[:-1] + lonlat[1:]) / 2


def segment_km(lonlat: NDArray[np.float64]) -> NDArray[np.float64]:
    """Km of each segment of a line."""
    _, _, metres = GEOD.inv(lonlat[:-1, 0], lonlat[:-1, 1], lonlat[1:, 0], lonlat[1:, 1])
    return np.asarray(metres, dtype=np.float64) / 1000


def band_km(lonlat: NDArray[np.float64], z: NDArray[np.float64], band_m: int) -> dict[int, float]:
    """Km of a line by elevation band floor, each segment in the band of its mean elevation.

    Segments with an endpoint lacking elevation (NaN) are left out.
    """
    if len(lonlat) < 2:
        return {}
    mean_z = (z[:-1] + z[1:]) / 2
    known = ~np.isnan(mean_z)
    floors = np.floor(mean_z[known] / band_m).astype(np.int64) * band_m
    km = segment_km(lonlat)[known]
    split: dict[int, float] = {}
    for floor, length in zip(floors.tolist(), km.tolist(), strict=True):
        split[floor] = split.get(floor, 0.0) + length
    return split
