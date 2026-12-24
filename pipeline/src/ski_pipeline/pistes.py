from collections.abc import Iterable
from typing import Any, Literal, NamedTuple, TypedDict

import numpy as np
import shapely
from shapely.geometry import LineString

from ski_pipeline.config import DIFFICULTIES
from ski_pipeline.network import Floats, project, unproject

# 5 decimal places of a degree is about 1 m.
DECIMALS = 5


class PisteLine(NamedTuple):
    coordinates: Floats
    # None for lifts and for runs without a mapped difficulty.
    difficulty: str | None
    is_lift: bool


class PisteProperties(TypedDict):
    lift: bool
    difficulty: str | None


class PisteFeature(TypedDict):
    type: Literal["Feature"]
    geometry: dict[str, Any]
    properties: PisteProperties


def piste_coordinates(lonlat: Floats, simplify_m: float) -> Floats | None:
    """A run or lift simplified by simplify_m metres, as rounded lon/lat. None without length."""
    if len(lonlat) < 2:
        return None
    line = shapely.simplify(LineString(project(lonlat)), simplify_m)
    rounded = np.round(unproject(shapely.get_coordinates(line)), DECIMALS)
    return None if np.all(rounded == rounded[0]) else rounded


def piste_features(lines: Iterable[PisteLine]) -> list[PisteFeature]:
    """One MultiLineString for the lifts and for each difficulty that has runs."""
    groups: dict[tuple[bool, str | None], list[list[list[float]]]] = {
        (True, None): [],
        (False, None): [],
        **{(False, difficulty): [] for difficulty in DIFFICULTIES},
    }
    for line in lines:
        groups[line.is_lift, line.difficulty].append(line.coordinates.tolist())
    return [
        {
            "type": "Feature",
            "geometry": {"type": "MultiLineString", "coordinates": coordinates},
            "properties": {"lift": is_lift, "difficulty": difficulty},
        }
        for (is_lift, difficulty), coordinates in groups.items()
        if coordinates
    ]
