import math
from array import array
from bisect import bisect_left

EARTH_RADIUS_M = 6371008.8
METRES_PER_DEG = math.pi / 180 * EARTH_RADIUS_M
CELL_MARGIN = 1.01


class UnionFind:
    def __init__(self) -> None:
        self._parent: list[int] = []

    def add(self) -> int:
        self._parent.append(len(self._parent))
        return len(self._parent) - 1

    def find(self, item: int) -> int:
        parent = self._parent
        root = item
        while parent[root] != root:
            root = parent[root]
        while parent[item] != root:
            parent[item], item = root, parent[item]
        return root

    def union(self, a: int, b: int) -> None:
        root_a, root_b = self.find(a), self.find(b)
        if root_a != root_b:
            self._parent[max(root_a, root_b)] = min(root_a, root_b)


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    h = (
        math.sin((p2 - p1) / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(h))


class VertexIndex:
    def __init__(self, tolerance_m: float) -> None:
        self._tolerance_m = tolerance_m
        self._row_deg = tolerance_m * CELL_MARGIN / METRES_PER_DEG
        self._col_deg: dict[int, float] = {}
        self._lons = array("d")
        self._lats = array("d")
        self._owners = array("i")
        self._queries = array("i")

    def add(self, owner: int, lon: float, lat: float, *, query: bool) -> None:
        if query:
            self._queries.append(len(self._lons))
        self._lons.append(lon)
        self._lats.append(lat)
        self._owners.append(owner)

    def _col_width(self, row: int) -> float:
        width = self._col_deg.get(row)
        if width is None:
            lat = math.radians((row + 0.5) * self._row_deg)
            width = self._tolerance_m * CELL_MARGIN / (METRES_PER_DEG * max(math.cos(lat), 0.01))
            self._col_deg[row] = width
        return width

    def _key(self, row: int, lon: float) -> tuple[int, int]:
        return row, math.floor(lon / self._col_width(row))

    def connect(self, links: UnionFind) -> None:
        stride = 1 << 24
        keys = array("q")
        for lon, lat in zip(self._lons, self._lats, strict=True):
            row, col = self._key(math.floor(lat / self._row_deg), lon)
            keys.append(row * stride + col)
        order = array("i", sorted(range(len(keys)), key=keys.__getitem__))
        sorted_keys = array("q", (keys[i] for i in order))
        del keys

        total = len(sorted_keys)
        for q in self._queries:
            lon, lat, owner = self._lons[q], self._lats[q], self._owners[q]
            base_row = math.floor(lat / self._row_deg)
            for row in (base_row - 1, base_row, base_row + 1):
                col = math.floor(lon / self._col_width(row))
                for c in (col - 1, col, col + 1):
                    key = row * stride + c
                    pos = bisect_left(sorted_keys, key)
                    while pos < total and sorted_keys[pos] == key:
                        v = order[pos]
                        other = self._owners[v]
                        pos += 1
                        if other == owner or links.find(other) == links.find(owner):
                            continue
                        if haversine_m(lon, lat, self._lons[v], self._lats[v]) <= self._tolerance_m:
                            links.union(owner, other)
