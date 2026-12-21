from functools import cache

import numpy as np
from numpy.typing import NDArray
from pyproj import Transformer
from scipy.sparse import coo_array
from scipy.sparse.csgraph import connected_components
from scipy.spatial import KDTree

LINK_CRS = "EPSG:3035"
QUERY_CHUNK = 200_000

Floats = NDArray[np.float64]
Ints = NDArray[np.int64]
Bools = NDArray[np.bool_]


class VertexSet:
    def __init__(self) -> None:
        self._xy: list[Floats] = []
        self._owners: list[int] = []
        self._query_xy: list[Floats] = []
        self._query_owners: list[int] = []
        self._tree: KDTree | None = None
        self._vertex_owners: Ints | None = None

    def add(self, owner: int, xy: Floats, *, all_query: bool) -> None:
        self._xy.append(xy)
        self._owners.append(owner)
        query = xy if all_query else xy[[0, -1]]
        self._query_xy.append(query)
        self._query_owners.append(owner)

    def _flatten(self, parts: list[Floats], owners: list[int]) -> tuple[Floats, Ints]:
        lengths = np.fromiter((len(p) for p in parts), dtype=np.int64, count=len(parts))
        owner_ids = np.repeat(np.asarray(owners, dtype=np.int64), lengths)
        return project(np.concatenate(parts)), owner_ids

    def components(self, count: int, tolerance_m: float, bridging: Bools) -> Ints:
        if not count:
            return np.empty(0, dtype=np.int64)
        vertices, vertex_owners = self._flatten(self._xy, self._owners)
        queries, query_owners = self._flatten(self._query_xy, self._query_owners)
        tree = KDTree(vertices)
        self._tree, self._vertex_owners = tree, vertex_owners

        edges: list[Ints] = []
        for start in range(0, len(queries), QUERY_CHUNK):
            chunk = slice(start, start + QUERY_CHUNK)
            pairs = KDTree(queries[chunk]).sparse_distance_matrix(
                tree, tolerance_m, output_type="ndarray"
            )
            a = query_owners[chunk][pairs["i"]]
            b = vertex_owners[pairs["j"]]
            distinct = a != b
            edges.append(np.unique(a[distinct] * count + b[distinct]))
        codes = np.concatenate(edges)
        a, b = codes // count, codes % count
        linking = bridging[a] & bridging[b]
        graph = coo_array(
            (np.ones(int(linking.sum()), dtype=np.int8), (a[linking], b[linking])),
            shape=(count, count),
        )
        _, labels = connected_components(graph, directed=False)
        labels = labels.astype(np.int64)
        # Non-bridging features never join two components: each joins one it touches.
        for attached, anchor in ((a, b), (b, a)):
            attach = ~bridging[attached] & bridging[anchor]
            labels[attached[attach]] = labels[anchor[attach]]
        return labels

    def nearest(self, lonlat: Floats) -> tuple[Floats, Ints]:
        if self._tree is None or self._vertex_owners is None:
            raise ValueError("nearest() needs components() to have run")
        distances, indices = self._tree.query(project(lonlat))
        return np.asarray(distances, dtype=np.float64), self._vertex_owners[indices]


@cache
def _transformer(source: str, target: str) -> Transformer:
    return Transformer.from_crs(source, target, always_xy=True)


def project(lonlat: Floats) -> Floats:
    """Lon/lat to metres in LINK_CRS."""
    x, y = _transformer("EPSG:4326", LINK_CRS).transform(lonlat[:, 0], lonlat[:, 1])
    return np.column_stack((x, y))


def unproject(xy: Floats) -> Floats:
    """Metres in LINK_CRS to lon/lat."""
    lon, lat = _transformer(LINK_CRS, "EPSG:4326").transform(xy[:, 0], xy[:, 1])
    return np.column_stack((lon, lat))
