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


class VertexSet:
    def __init__(self) -> None:
        self._xy: list[Floats] = []
        self._owners: list[int] = []
        self._query_xy: list[Floats] = []
        self._query_owners: list[int] = []

    def add(self, owner: int, xy: Floats, *, all_query: bool) -> None:
        self._xy.append(xy)
        self._owners.append(owner)
        query = xy if all_query else xy[[0, -1]]
        self._query_xy.append(query)
        self._query_owners.append(owner)

    def _flatten(self, parts: list[Floats], owners: list[int]) -> tuple[Floats, Ints]:
        lengths = np.fromiter((len(p) for p in parts), dtype=np.int64, count=len(parts))
        lonlat = np.concatenate(parts)
        x, y = Transformer.from_crs("EPSG:4326", LINK_CRS, always_xy=True).transform(
            lonlat[:, 0], lonlat[:, 1]
        )
        return np.column_stack((x, y)), np.repeat(np.asarray(owners, dtype=np.int64), lengths)

    def components(self, count: int, tolerance_m: float) -> Ints:
        if not count:
            return np.empty(0, dtype=np.int64)
        vertices, vertex_owners = self._flatten(self._xy, self._owners)
        queries, query_owners = self._flatten(self._query_xy, self._query_owners)
        tree = KDTree(vertices)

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
        graph = coo_array(
            (np.ones(len(codes), dtype=np.int8), (codes // count, codes % count)),
            shape=(count, count),
        )
        _, labels = connected_components(graph, directed=False)
        return labels.astype(np.int64)
