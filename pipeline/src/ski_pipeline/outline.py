from collections.abc import Iterable, Sequence

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.validation import make_valid

from ski_pipeline.network import Floats, project, unproject

# 4 decimal places of a degree is about 10 m.
DECIMALS = 4
# An area's map point is rounded to 5 decimal places, about 1 m.
POINT_DECIMALS = 5
# How far off the true centre of an outline's widest spot the fallback point may be.
WIDEST_TOLERANCE_M = 10.0

Outline = Polygon | MultiPolygon


def outline_line(lonlat: Floats, simplify_m: float) -> LineString | None:
    """A run or lift as a line in metres, simplified so the outline stage stays small."""
    if len(lonlat) < 2:
        return None
    return shapely.simplify(LineString(project(lonlat)), simplify_m)


def outline(lines: Sequence[LineString], buffer_m: float, simplify_m: float) -> Outline | None:
    """The buffered union of lines in metres, holes removed, as a valid lon/lat (Multi)Polygon.

    None when there are no lines.
    """
    if not lines:
        return None
    footprint = shapely.multilinestrings(lines).buffer(buffer_m)
    # Filling holes can put one part inside another, so union the filled parts again.
    filled = shapely.union_all(
        [Polygon(part.exterior) for part in shapely.get_parts(footprint) if not part.is_empty]
    )
    simplified = shapely.simplify(filled, simplify_m, preserve_topology=True)
    lonlat = shapely.transform(simplified, unproject)
    return rounded(lonlat)


def inside_point(shape: Outline, candidates: Iterable[tuple[float, float]]) -> tuple[float, float]:
    """A point inside shape, rounded to POINT_DECIMALS.

    The first candidate inside it, else the centre of the widest spot of its largest part, which
    is usually where its runs and lifts are densest.
    """
    for lon, lat in candidates:
        point = _round_point(lon, lat)
        if shape.contains(Point(point)):
            return point
    largest = max(shapely.get_parts(shape), key=lambda part: part.area)
    metres = shapely.transform(largest, project)
    centre = shapely.get_point(shapely.maximum_inscribed_circle(metres, WIDEST_TOLERANCE_M), 0)
    lon, lat = unproject(np.array([[centre.x, centre.y]]))[0]
    return _round_point(float(lon), float(lat))


def _round_point(lon: float, lat: float) -> tuple[float, float]:
    return (round(lon, POINT_DECIMALS), round(lat, POINT_DECIMALS))


def _round_coords(coords: Floats) -> Floats:
    return np.round(coords, DECIMALS)


def _polygonal(geometry: BaseGeometry) -> Outline | None:
    parts = [p for p in shapely.get_parts(geometry) if isinstance(p, Polygon) and not p.is_empty]
    if not parts:
        return None
    return parts[0] if len(parts) == 1 else MultiPolygon(parts)


def rounded(geometry: BaseGeometry) -> Outline | None:
    """Round coordinates, repairing self-intersections the rounding creates.

    None when nothing polygonal is left.
    """
    result = shapely.transform(geometry, _round_coords)
    if not result.is_valid:
        # Snapping to the rounding grid keeps the repaired geometry valid once rounded again.
        repaired = shapely.set_precision(make_valid(result), 10**-DECIMALS)
        result = shapely.transform(repaired, _round_coords)
    return _polygonal(result)
