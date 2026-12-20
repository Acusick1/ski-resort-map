import json
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, TypedDict, cast

import ijson

from ski_pipeline.config import Config
from ski_pipeline.network import UnionFind, VertexIndex, haversine_m

EARTH_RADIUS_KM = 6371.0088
UNNAMED = "Unnamed ski area"
OPENSKIMAP_URL = "https://openskimap.org/?obj="


class Geometry(TypedDict):
    type: str
    coordinates: Any


class Place(TypedDict, total=False):
    iso3166_1Alpha2: str


class ViewportHint(TypedDict, total=False):
    center: list[float]


class SkiAreaRef(TypedDict, total=False):
    properties: dict[str, Any]


class SkiAreaProps(TypedDict, total=False):
    id: str
    name: str | None
    status: str | None
    activities: list[str]
    places: list[Place]
    viewportHint: ViewportHint
    statistics: dict[str, Any]


class LinkProps(TypedDict, total=False):
    id: str
    status: str | None
    uses: list[str] | None
    skiAreas: list[SkiAreaRef]


@dataclass
class SkiArea:
    id: str
    name: str | None
    countries: set[str]
    downhill_km: float
    location: tuple[float, float] | None


@dataclass(slots=True)
class NetworkFeature:
    id: str
    areas: tuple[str, ...]
    km: float
    is_lift: bool
    min_z: float | None
    max_z: float | None
    lon_sum: float
    lat_sum: float
    vertices: int


@dataclass
class Component:
    first_id: str = ""
    km: float = 0.0
    lifts: int = 0
    min_z: float | None = None
    max_z: float | None = None
    lon_sum: float = 0.0
    lat_sum: float = 0.0
    vertices: int = 0
    area_km: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class BuildSummary:
    areas_read: int
    areas_kept: int
    linked_emitted: int
    linked_excluded: int


def _features(path: Path) -> Iterator[dict[str, Any]]:
    with path.open("rb") as f:
        yield from ijson.items(f, "features.item", use_float=True)


def _downhill_km(statistics: dict[str, Any] | None) -> float:
    if statistics is None:
        return 0.0
    try:
        by_difficulty = statistics["runs"]["byActivity"]["downhill"]["byDifficulty"]
    except (KeyError, TypeError):
        return 0.0
    return sum(
        float(d.get("lengthInKm") or 0.0) for d in by_difficulty.values() if isinstance(d, dict)
    )


def _polygon_mean(ring: list[list[float]]) -> tuple[float, float] | None:
    if not ring:
        return None
    return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))


def _location(geometry: Geometry | None, props: SkiAreaProps) -> tuple[float, float] | None:
    center = props.get("viewportHint", {}).get("center")
    if center:
        return (center[0], center[1])
    if not geometry:
        return None
    coords = geometry["coordinates"]
    match geometry["type"]:
        case "Point":
            return (coords[0], coords[1])
        case "Polygon":
            return _polygon_mean(coords[0])
        case "MultiPolygon":
            return _polygon_mean(coords[0][0])
    return None


def _read_ski_areas(path: Path, countries: frozenset[str]) -> tuple[dict[str, SkiArea], int]:
    kept: dict[str, SkiArea] = {}
    read = 0
    for feature in _features(path):
        read += 1
        props = cast(SkiAreaProps, feature.get("properties") or {})
        if props.get("status") != "operating" or "downhill" not in (props.get("activities") or []):
            continue
        codes = {
            p["iso3166_1Alpha2"] for p in props.get("places") or [] if p.get("iso3166_1Alpha2")
        }
        if not codes & countries:
            continue
        area = SkiArea(
            id=props["id"],
            name=props.get("name"),
            countries=codes,
            downhill_km=_downhill_km(props.get("statistics")),
            location=_location(cast(Geometry | None, feature.get("geometry")), props),
        )
        kept[area.id] = area
    return kept, read


def _line_km(line: list[list[float]]) -> float:
    return (
        sum(haversine_m(a[0], a[1], b[0], b[1]) for a, b in zip(line, line[1:], strict=False))
        / 1000
    )


def _length_km(geometry: Geometry) -> float:
    coords = geometry["coordinates"]
    match geometry["type"]:
        case "LineString":
            return _line_km(coords)
        case "MultiLineString":
            return sum(_line_km(line) for line in coords)
    return 0.0


def _elevations(coords: Any) -> Iterator[float]:
    if coords and isinstance(coords[0], list):
        for part in coords:
            yield from _elevations(part)
    elif coords and len(coords) >= 3 and coords[2] is not None:
        yield coords[2]


def _vertex_groups(geometry: Geometry) -> Iterator[tuple[list[list[float]], bool]]:
    coords = geometry["coordinates"]
    match geometry["type"]:
        case "LineString":
            yield coords, False
        case "MultiLineString":
            for line in coords:
                yield line, False
        case "Polygon":
            yield coords[0], True
        case "MultiPolygon":
            for polygon in coords:
                yield polygon[0], True


def _read_network(
    path: Path,
    kept: dict[str, SkiArea],
    *,
    is_lift: bool,
    index: VertexIndex,
    links: UnionFind,
    features: list[NetworkFeature],
) -> None:
    for feature in _features(path):
        props = cast(LinkProps, feature.get("properties") or {})
        geometry = cast(Geometry | None, feature.get("geometry"))
        if geometry is None or props.get("status") not in ("operating", None):
            continue
        downhill = False
        if not is_lift:
            uses = props.get("uses") or []
            downhill = "downhill" in uses
            if not downhill and "connection" not in uses:
                continue
        areas = tuple(
            ref["properties"]["id"]
            for ref in props.get("skiAreas") or []
            if ref.get("properties", {}).get("id") in kept
        )
        if not areas:
            continue

        owner = links.add()
        lon_sum = lat_sum = 0.0
        vertices = 0
        for group, all_query in _vertex_groups(geometry):
            last = len(group) - 1
            for i, coord in enumerate(group):
                index.add(owner, coord[0], coord[1], query=all_query or i in (0, last))
                lon_sum += coord[0]
                lat_sum += coord[1]
            vertices += len(group)
        zs = list(_elevations(geometry["coordinates"]))
        features.append(
            NetworkFeature(
                id=props["id"],
                areas=areas,
                km=_length_km(geometry) if downhill else 0.0,
                is_lift=is_lift,
                min_z=min(zs) if zs else None,
                max_z=max(zs) if zs else None,
                lon_sum=lon_sum,
                lat_sum=lat_sum,
                vertices=vertices,
            )
        )


def _candidates(
    component: Component, kept: dict[str, SkiArea], totals: dict[str, float]
) -> tuple[list[SkiArea], set[str]]:
    def order(ids: list[str]) -> list[SkiArea]:
        return sorted((kept[i] for i in ids), key=lambda a: (-component.area_km[a.id], a.id))

    majority = [a for a, km in component.area_km.items() if totals[a] and km / totals[a] > 0.5]
    rest = [a for a in component.area_km if a not in majority]
    return order(majority) + order(rest), set(majority)


def _feature(
    component: Component, kept: dict[str, SkiArea], totals: dict[str, float]
) -> dict[str, Any] | None:
    ordered, majority = _candidates(component, kept, totals)
    if not ordered:
        return None
    display = ordered[0]
    members = [a for a in ordered if a.id in majority] or [display]
    name = next((a.name for a in ordered if a.name), UNNAMED)
    if display.id in majority and display.location is not None:
        location = display.location
    else:
        location = (
            component.lon_sum / component.vertices,
            component.lat_sum / component.vertices,
        )
    summit = None if component.max_z is None else round(component.max_z)
    base = None if component.min_z is None else round(component.min_z)
    ids = [a.id for a in members if a.id in majority]
    return {
        "type": "Feature",
        "geometry": {
            "type": "Point",
            "coordinates": [round(location[0], 5), round(location[1], 5)],
        },
        "properties": {
            "id": min(ids) if ids else f"component-{component.first_id}",
            "name": name,
            "countries": sorted({c for a in members for c in a.countries}),
            "summit_elevation_m": summit,
            "base_elevation_m": base,
            "vertical_m": None if summit is None or base is None else summit - base,
            "piste_km": round(component.km, 1),
            "lift_count": component.lifts,
            "openskimap_url": f"{OPENSKIMAP_URL}{display.id}",
        },
    }


def build(input_dir: Path, output: Path, config: Config) -> BuildSummary:
    kept, read = _read_ski_areas(input_dir / "ski_areas.geojson", config.countries)
    links = UnionFind()
    index = VertexIndex(config.link_tolerance_m)
    network: list[NetworkFeature] = []
    for name, is_lift in (("runs", False), ("lifts", True)):
        _read_network(
            input_dir / f"{name}.geojson",
            kept,
            is_lift=is_lift,
            index=index,
            links=links,
            features=network,
        )
    index.connect(links)
    del index

    totals: dict[str, float] = defaultdict(float)
    for feature in network:
        for area in feature.areas:
            totals[area] += feature.km

    components: dict[int, Component] = defaultdict(Component)
    for i, feature in enumerate(network):
        c = components[links.find(i)]
        if not c.first_id or feature.id < c.first_id:
            c.first_id = feature.id
        c.km += feature.km
        c.lifts += feature.is_lift
        c.lon_sum += feature.lon_sum
        c.lat_sum += feature.lat_sum
        c.vertices += feature.vertices
        for area in feature.areas:
            c.area_km[area] = c.area_km.get(area, 0.0) + feature.km
        if feature.min_z is not None and feature.max_z is not None:
            c.min_z = feature.min_z if c.min_z is None else min(c.min_z, feature.min_z)
            c.max_z = feature.max_z if c.max_z is None else max(c.max_z, feature.max_z)

    features: list[dict[str, Any]] = []
    for component in components.values():
        if round(component.km, 1) < config.min_piste_km:
            continue
        emitted = _feature(component, kept, totals)
        if emitted is not None:
            features.append(emitted)
    features.sort(key=lambda f: f["properties"]["id"])

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(
            {"type": "FeatureCollection", "features": features},
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    return BuildSummary(
        areas_read=read,
        areas_kept=len(kept),
        linked_emitted=len(features),
        linked_excluded=len(components) - len(features),
    )
