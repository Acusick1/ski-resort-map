from collections.abc import Sequence

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.validation import make_valid

from ski_pipeline.network import Floats, project, unproject

# 4 decimal places of a degree is about 10 m.
DECIMALS = 4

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
