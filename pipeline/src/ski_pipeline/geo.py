import numpy as np
from numpy.typing import NDArray
from pyproj import Geod

GEOD = Geod(ellps="WGS84")


def line_km(lonlat: NDArray[np.float64]) -> float:
    return GEOD.line_length(lonlat[:, 0], lonlat[:, 1]) / 1000
