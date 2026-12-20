import json
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import ijson
import numpy as np
from pyproj import Geod

from ski_pipeline.config import DIFFICULTIES, LEVELS, Config
from ski_pipeline.network import VertexSet
from ski_pipeline.stats import Centroid, Component, ElevationRange, NetworkFeature

GEOD = Geod(ellps="WGS84")
OPENSKIMAP_URL = "https://openskimap.org/?obj="
DIFFICULTY_COLOURS = {
    "novice": "green",
    "easy": "blue",
    "intermediate": "red",
    "advanced": "black",
    "expert": "black",
}
FREERIDE_DIFFICULTIES = frozenset({"freeride", "extreme"})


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
    grooming: str | None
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
    piste_km_by_difficulty: dict[str, float]
    freeride_km: float
    good_for: list[str]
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
    vertices: VertexSet,
    features: list[NetworkFeature],
) -> None:
    for feature in _features(path):
        props = cast(LinkProps, feature.get("properties") or {})
        geometry = cast(Geometry | None, feature.get("geometry"))
        if geometry is None or props.get("status") not in ("operating", None):
            continue
        measured = False
        off_piste = False
        difficulty = None
        if not is_lift:
            uses = props.get("uses") or []
            connection = "connection" in uses
            if "downhill" not in uses and not connection:
                continue
            off_route = (
                props.get("difficulty") in FREERIDE_DIFFICULTIES
                or props.get("grooming") == "backcountry"
            )
            # An off-route connection still links terrain but adds no km of either kind.
            off_piste = off_route and not connection
            measured = "downhill" in uses and (off_piste or not off_route)
            difficulty = DIFFICULTY_COLOURS.get(props.get("difficulty") or "")
        areas = tuple(
            ref["properties"]["id"]
            for ref in props.get("skiAreas") or []
            if ref.get("properties", {}).get("id") in kept
        )
        if not areas:
            continue

        owner = len(features)
        centroid = Centroid()
        km = 0.0
        for group, is_ring in _vertex_groups(geometry):
            lonlat = np.asarray(group, dtype=np.float64)[:, :2]
            vertices.add(owner, lonlat, all_query=is_ring)
            centroid.add(lonlat)
            if measured and not is_ring:
                km += GEOD.line_length(lonlat[:, 0], lonlat[:, 1]) / 1000
        elevation = ElevationRange()
        for z in _elevations(geometry["coordinates"]):
            elevation.add(z)
        features.append(
            NetworkFeature(
                id=props["id"],
                areas=areas,
                km=km,
                is_lift=is_lift,
                elevation=elevation,
                centroid=centroid,
                difficulty=difficulty,
                off_piste=off_piste,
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


def _good_for(by_difficulty: dict[str, float], config: Config) -> list[str]:
    return [
        level
        for level in LEVELS
        if sum(by_difficulty[d] for d in config.good_for[level].difficulties)
        >= config.good_for[level].min_km
    ]


def _feature(
    component: Component, kept: dict[str, SkiArea], totals: dict[str, float], config: Config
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
    by_difficulty = {d: round(component.difficulty_km.get(d, 0.0), 1) for d in DIFFICULTIES}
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
            "piste_km_by_difficulty": by_difficulty,
            "freeride_km": round(component.off_piste_km, 1),
            "good_for": _good_for(by_difficulty, config),
            "lift_count": component.lifts,
            "openskimap_url": f"{OPENSKIMAP_URL}{display.id}",
        },
    }


def _previous_count(previous: Path) -> int:
    with previous.open("rb") as f:
        return sum(1 for _ in ijson.items(f, "features.item"))


def build(
    input_dir: Path, output: Path, config: Config, previous: Path | None = None
) -> BuildSummary:
    kept, read = _read_ski_areas(input_dir / "ski_areas.geojson", config.countries)
    vertices = VertexSet()
    network: list[NetworkFeature] = []
    for name, is_lift in (("runs", False), ("lifts", True)):
        _read_network(
            input_dir / f"{name}.geojson",
            kept,
            is_lift=is_lift,
            vertices=vertices,
            features=network,
        )
    bridging = np.fromiter((not f.off_piste for f in network), dtype=np.bool_, count=len(network))
    labels = vertices.components(len(network), config.link_tolerance_m, bridging)
    del vertices

    totals: dict[str, float] = defaultdict(float)
    for feature in network:
        if feature.off_piste:
            continue
        for area in feature.areas:
            totals[area] += feature.km

    components: dict[int, Component] = defaultdict(Component)
    for i, feature in enumerate(network):
        components[int(labels[i])].add(feature)

    features: list[LinkedAreaFeature] = []
    for component in components.values():
        if round(component.km, 1) < config.min_piste_km:
            continue
        emitted = _feature(component, kept, totals, config)
        if emitted is not None:
            features.append(emitted)
    features.sort(key=lambda f: f["properties"]["id"])

    if len(features) < config.min_linked_areas:
        raise BuildError(
            f"only {len(features)} linked areas emitted, expected at least "
            f"{config.min_linked_areas}; input data is probably incomplete"
        )
    if previous is not None:
        floor = _previous_count(previous) * (1 - config.max_linked_area_drop)
        if len(features) < floor:
            raise BuildError(
                f"only {len(features)} linked areas emitted, fewer than {floor:.0f} allowed "
                f"against the previous dataset {previous}; input data is probably incomplete"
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
