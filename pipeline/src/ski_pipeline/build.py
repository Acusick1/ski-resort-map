import json
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import ijson

from ski_pipeline.config import Config
from ski_pipeline.network import UnionFind, VertexIndex, haversine_m
from ski_pipeline.stats import Centroid, Component, ElevationRange, NetworkFeature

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


class LinkProps(TypedDict, total=False):
    id: str
    difficulty: str | None
    status: str | None
    uses: list[str] | None
    skiAreas: list[SkiAreaRef]


@dataclass
class SkiArea:
    id: str
    name: str | None
    countries: set[str]
    location: tuple[float, float] | None


class PointGeometry(TypedDict):
    type: Literal["Point"]
    coordinates: list[float]


class FeatureProperties(TypedDict):
    id: str
    name: str | None
    countries: list[str]
    summit_elevation_m: int | None
    base_elevation_m: int | None
    vertical_m: int | None
    piste_km: float
    lift_count: int
    openskimap_url: str


class LinkedAreaFeature(TypedDict):
    type: Literal["Feature"]
    geometry: PointGeometry
    properties: FeatureProperties


class BuildError(Exception):
    pass


@dataclass(frozen=True)
class BuildSummary:
    areas_read: int
    areas_kept: int
    linked_emitted: int
    linked_excluded: int


def _features(path: Path) -> Iterator[dict[str, Any]]:
    with path.open("rb") as f:
        yield from ijson.items(f, "features.item", use_float=True)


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
        piste = False
        connection = False
        if not is_lift:
            uses = props.get("uses") or []
            piste = "downhill" in uses and props.get("difficulty") != "freeride"
            connection = "connection" in uses
            if not piste and not connection:
                continue
        areas = tuple(
            ref["properties"]["id"]
            for ref in props.get("skiAreas") or []
            if ref.get("properties", {}).get("id") in kept
        )
        if not areas:
            continue

        owner = links.add()
        centroid = Centroid()
        for group, all_query in _vertex_groups(geometry):
            last = len(group) - 1
            for i, coord in enumerate(group):
                index.add(owner, coord[0], coord[1], query=all_query or i in (0, last))
                centroid.add(coord[0], coord[1])
        elevation = ElevationRange()
        for z in _elevations(geometry["coordinates"]):
            elevation.add(z)
        features.append(
            NetworkFeature(
                id=props["id"],
                areas=areas,
                km=_length_km(geometry) if piste else 0.0,
                is_lift=is_lift,
                elevation=elevation,
                centroid=centroid,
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
) -> LinkedAreaFeature | None:
    ordered, majority = _candidates(component, kept, totals)
    centre = component.centroid.mean()
    if not ordered or centre is None:
        return None
    display = ordered[0]
    majority_ids = sorted(a.id for a in ordered if a.id in majority)
    contributing = [a for a in ordered if component.area_km[a.id] > 0]
    location = display.location if display.id in majority and display.location else centre
    top, base = component.elevation.max_z, component.elevation.min_z
    summit = None if top is None else round(top)
    bottom = None if base is None else round(base)
    return {
        "type": "Feature",
        "geometry": {
            "type": "Point",
            "coordinates": [round(location[0], 5), round(location[1], 5)],
        },
        "properties": {
            "id": majority_ids[0] if majority_ids else f"component-{component.first_id}",
            "name": next((a.name for a in ordered if a.name), None),
            "countries": sorted({c for a in contributing for c in a.countries}),
            "summit_elevation_m": summit,
            "base_elevation_m": bottom,
            "vertical_m": None if summit is None or bottom is None else summit - bottom,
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
        components[links.find(i)].add(feature)

    features: list[LinkedAreaFeature] = []
    for component in components.values():
        if round(component.km, 1) < config.min_piste_km:
            continue
        emitted = _feature(component, kept, totals)
        if emitted is not None:
            features.append(emitted)
    features.sort(key=lambda f: f["properties"]["id"])

    if len(features) < config.min_linked_areas:
        raise BuildError(
            f"only {len(features)} linked areas emitted, expected at least "
            f"{config.min_linked_areas}; input data is probably incomplete"
        )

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
