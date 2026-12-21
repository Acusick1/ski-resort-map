from collections.abc import Sequence
from pathlib import Path
from typing import Any

import ijson
import numpy as np
import shapely
from numpy.typing import NDArray
from shapely import STRtree
from shapely.geometry import shape
from shapely.geometry.base import BaseGeometry
from shapely.validation import make_valid

from ski_pipeline.geo import line_km


class GlacierIndex:
    """Glacier outlines, queried for how much of a line network lies on ice."""

    def __init__(self, outlines: Sequence[BaseGeometry]) -> None:
        self._outlines = np.asarray(outlines, dtype=object)
        self._tree = STRtree(self._outlines)

    def __len__(self) -> int:
        return len(self._outlines)

    @classmethod
    def from_file(cls, path: Path) -> "GlacierIndex":
        outlines: list[BaseGeometry] = []
        with path.open("rb") as f:
            for feature in ijson.items(f, "features.item", use_float=True):
                geometry: dict[str, Any] | None = feature.get("geometry")
                if not geometry or geometry["type"] not in ("Polygon", "MultiPolygon"):
                    continue
                outline = shape(geometry)
                outlines.append(outline if outline.is_valid else make_valid(outline))
        return cls(outlines)

    def overlap_km(self, lines: Sequence[NDArray[np.float64]]) -> float:
        """Length of the lon/lat lines inside any outline; overlapping outlines count once."""
        network = shapely.multilinestrings([shapely.linestrings(line) for line in lines])
        hits = self._tree.query(network, predicate="intersects")
        if not len(hits):
            return 0.0
        ice = shapely.union_all(self._outlines[hits])
        inside = shapely.intersection(network, ice)
        return sum(
            line_km(np.asarray(part.coords)[:, :2])
            for part in shapely.get_parts(inside)
            if part.geom_type == "LineString"
        )
