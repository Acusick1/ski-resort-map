import json
from collections import defaultdict
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import ijson
import numpy as np
from numpy.typing import NDArray
from shapely.geometry import mapping

from ski_pipeline.config import DIFFICULTIES, LEVELS, Config, Override
from ski_pipeline.geo import band_km, line_km, segment_midpoints
from ski_pipeline.glacier import GlacierIndex
from ski_pipeline.network import VertexSet
from ski_pipeline.outline import Outline, inside_point, outline, outline_line
from ski_pipeline.pistes import PisteFeature, PisteLine, piste_coordinates, piste_features
from ski_pipeline.snow import SnowInputs, SnowKind, SnowReliability, SnowSource
from ski_pipeline.snow_cover import SnowCover
from ski_pipeline.stats import Centroid, Component, ElevationRange, NetworkFeature, SnowTerrain

OPENSKIMAP_URL = "https://openskimap.org/?obj="
DIFFICULTY_COLOURS = {
    "novice": "green",
    "easy": "blue",
    "intermediate": "red",
    "advanced": "black",
    "expert": "black",
}
FREERIDE_DIFFICULTIES = frozenset({"freeride", "extreme"})
OUTLINES_FILENAME = "outlines.geojson"
PISTES_DIRNAME = "pistes"
BYTES_PER_MB = 1_000_000
# An override point farther than this from any run or lift has probably gone stale.
MAX_OVERRIDE_DISTANCE_M = 1000.0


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


class SnowProperty(TypedDict):
    value: int
    kind: SnowKind


class FeatureProperties(TypedDict):
    id: str
    name: str | None
    villages: list[str]
    countries: list[str]
    # Elevations, piste km and outlines leave out freeride runs and ski routes, which count only
    # towards freeride_km.
    summit_elevation_m: int | None
    base_elevation_m: int | None
    vertical_m: int | None
    piste_km: float
    # Leaves out runs without a mapped difficulty, so it can sum to less than piste_km.
    piste_km_by_difficulty: dict[str, float]
    # Keyed by each band's floor in metres. Leaves out segments without elevation, so it can sum to
    # less than piste_km.
    piste_km_by_band: dict[str, float]
    freeride_km: float
    good_for: list[str]
    # A 1-5 estimate of how reliably natural snow stays, from the pistes' elevation, latitude and
    # April snow cover. Not snow depth or piste conditions.
    snow: SnowProperty | None
    # Keyed by share of clear April satellite observations, in percent: piste km whose cell showed
    # snow in at least that share. Piste without observations counts as not known to have snow.
    # None when the area has no observations at all.
    april_snow_km: dict[str, float] | None
    # Has glacier terrain. Doesn't mean summer skiing.
    glacier: bool
    lift_count: int
    openskimap_url: str


class LinkedAreaFeature(TypedDict):
    type: Literal["Feature"]
    geometry: PointGeometry
    properties: FeatureProperties


class OutlineProperties(TypedDict):
    id: str


class OutlineFeature(TypedDict):
    type: Literal["Feature"]
    geometry: dict[str, Any]
    properties: OutlineProperties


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


def _in_use(props: LinkProps) -> bool:
    return props.get("status") in ("operating", None)


def _kept_areas(props: LinkProps, kept: dict[str, SkiArea]) -> tuple[str, ...]:
    return tuple(
        ref["properties"]["id"]
        for ref in props.get("skiAreas") or []
        if ref.get("properties", {}).get("id") in kept
    )


def _is_off_piste(props: LinkProps) -> bool:
    return (
        props.get("difficulty") in FREERIDE_DIFFICULTIES or props.get("grooming") == "backcountry"
    )


def piste_midpoints(input_dir: Path, countries: frozenset[str]) -> NDArray[np.float64]:
    """Lon/lat midpoint of every piste segment, whatever the size of the area it is in."""
    kept, _ = _read_ski_areas(input_dir / "ski_areas.geojson", countries)
    midpoints: list[NDArray[np.float64]] = []
    for feature in _features(input_dir / "runs.geojson"):
        props = cast(LinkProps, feature.get("properties") or {})
        geometry = cast(Geometry | None, feature.get("geometry"))
        if (
            geometry is None
            or not _in_use(props)
            or "downhill" not in (props.get("uses") or [])
            or _is_off_piste(props)
            or not _kept_areas(props, kept)
        ):
            continue
        for group, is_ring in _vertex_groups(geometry):
            if not is_ring:
                midpoints.append(segment_midpoints(np.asarray(group, dtype=np.float64)[:, :2]))
    if not midpoints:
        raise BuildError(f"no pistes in {input_dir}")
    return np.concatenate(midpoints)


def _read_network(
    path: Path,
    kept: dict[str, SkiArea],
    *,
    is_lift: bool,
    vertices: VertexSet,
    features: list[NetworkFeature],
    glaciers: GlacierIndex,
    band_m: int,
    outline_simplify_m: float,
    piste_simplify_m: float,
    snow_cover: SnowCover,
) -> None:
    for feature in _features(path):
        props = cast(LinkProps, feature.get("properties") or {})
        geometry = cast(Geometry | None, feature.get("geometry"))
        if geometry is None or not _in_use(props):
            continue
        downhill = False
        off_piste = False
        colour = None
        if not is_lift:
            uses = props.get("uses") or []
            downhill = "downhill" in uses
            if not downhill and "connection" not in uses:
                continue
            difficulty = props.get("difficulty")
            off_piste = _is_off_piste(props)
            colour = None if difficulty is None else DIFFICULTY_COLOURS.get(difficulty)
        areas = _kept_areas(props, kept)
        if not areas:
            continue

        owner = len(features)
        centroid = Centroid()
        km = 0.0
        bands: dict[int, float] = {}
        snow = SnowTerrain()
        lines: list[NDArray[np.float64]] = []
        for group, is_ring in _vertex_groups(geometry):
            points = np.asarray(group, dtype=np.float64)
            lonlat = points[:, :2]
            vertices.add(owner, lonlat, all_query=is_ring)
            centroid.add(lonlat)
            if not is_ring and (is_lift or (downhill and not off_piste)):
                lines.append(lonlat)
            if downhill and not is_ring:
                km += line_km(lonlat)
                if not off_piste:
                    z = points[:, 2] if points.shape[1] > 2 else np.full(len(points), np.nan)
                    for band, band_length in band_km(lonlat, z, band_m).items():
                        bands[band] = bands.get(band, 0.0) + band_length
                    snow.add(lonlat, z, snow_cover)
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
                difficulty=colour,
                off_piste=off_piste,
                glacier_km=glaciers.overlap_km(lines) if lines else 0.0,
                band_km=bands,
                snow=snow,
                outline_lines=[
                    line
                    for line in (outline_line(lonlat, outline_simplify_m) for lonlat in lines)
                    if line is not None
                ],
                pistes=[
                    PisteLine(coordinates, colour, is_lift)
                    for coordinates in (
                        piste_coordinates(lonlat, piste_simplify_m) for lonlat in lines
                    )
                    if coordinates is not None
                ],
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


def _good_for_levels(by_difficulty: dict[str, float], config: Config) -> list[str]:
    return [
        level
        for level in LEVELS
        if sum(by_difficulty[d] for d in config.good_for[level].difficulties)
        >= config.good_for[level].min_km
    ]


def _feature(
    component: Component,
    kept: dict[str, SkiArea],
    totals: dict[str, float],
    config: Config,
    snow: SnowSource,
    override: Override | None,
    shape: Outline | None,
) -> LinkedAreaFeature | None:
    ordered, majority = _candidates(component, kept, totals)
    centre = component.centroid.mean()
    if not ordered or centre is None:
        return None
    display = ordered[0]
    majority_ids = sorted(a.id for a in ordered if a.id in majority)
    contributing = [a for a in ordered if component.area_km[a.id] > 0]
    top, base = component.elevation.max_z, component.elevation.min_z
    summit = None if top is None else round(top)
    bottom = None if base is None else round(base)
    by_difficulty = {d: round(component.difficulty_km.get(d, 0.0), 1) for d in DIFFICULTIES}
    rounded_bands = {band: round(km, 1) for band, km in sorted(component.band_km.items())}
    by_band = {str(band): km for band, km in rounded_bands.items() if km > 0}
    auto_name = next((a.name for a in ordered if a.name), None)
    name = override.name if override and override.name else auto_name
    if override:
        area_id = override.key
    elif majority_ids:
        area_id = majority_ids[0]
    else:
        area_id = f"component-{component.first_id}"
    if shape is None:
        raise BuildError(f"linked area {area_id} has no outline")
    if not shape.is_valid:
        raise BuildError(f"linked area {area_id} has an invalid outline after rounding")
    source = [display.location] if display.id in majority and display.location else []
    location = inside_point(shape, [*source, centre])
    piste_elevation = component.snow.mean_elevation()
    metric = (
        None
        if piste_elevation is None
        else snow.metric(
            SnowInputs(
                lat=location[1],
                elevation_m=piste_elevation,
                april_cover=component.snow.april_cover(),
                cover_fraction=component.snow.covered_km / component.km,
            )
        )
    )
    # Summed by segment, so it can drift a hair above piste_km, which is measured by line.
    snow_km = component.snow.april_snow_km()
    return {
        "type": "Feature",
        "geometry": {
            "type": "Point",
            "coordinates": list(location),
        },
        "properties": {
            "id": area_id,
            "name": name,
            "villages": list(override.villages) if override else [],
            "countries": sorted({c for a in contributing for c in a.countries}),
            "summit_elevation_m": summit,
            "base_elevation_m": bottom,
            "vertical_m": None if summit is None or bottom is None else summit - bottom,
            "piste_km": round(component.km, 1),
            "piste_km_by_difficulty": by_difficulty,
            "piste_km_by_band": by_band,
            "freeride_km": round(component.off_piste_km, 1),
            "good_for": _good_for_levels(by_difficulty, config),
            "snow": None if metric is None else {"value": metric.value, "kind": metric.kind},
            "april_snow_km": None
            if snow_km is None
            else {str(share): round(min(km, component.km), 1) for share, km in snow_km.items()},
            "glacier": component.glacier_km >= config.min_glacier_overlap_km,
            "lift_count": component.lifts,
            "openskimap_url": f"{OPENSKIMAP_URL}{display.id}",
        },
    }


def _outline_feature(area_id: str, shape: Outline) -> OutlineFeature:
    return {
        "type": "Feature",
        "geometry": dict(mapping(shape)),
        "properties": {"id": area_id},
    }


def _collection(
    features: Sequence[LinkedAreaFeature] | Sequence[OutlineFeature] | Sequence[PisteFeature],
) -> str:
    return json.dumps(
        {"type": "FeatureCollection", "features": features},
        ensure_ascii=False,
        separators=(",", ":"),
    )


def _megabytes(texts: Iterable[str]) -> float:
    return sum(len(text.encode("utf-8")) for text in texts) / BYTES_PER_MB


def _write_pistes(folder: Path, texts: dict[str, str]) -> None:
    folder.mkdir(exist_ok=True)
    names = {f"{area_id}.geojson" for area_id in texts}
    for stale in folder.glob("*.geojson"):
        if stale.name not in names:
            stale.unlink()
    for area_id, text in texts.items():
        (folder / f"{area_id}.geojson").write_text(text, encoding="utf-8")


def _previous_count(previous: Path) -> int:
    with previous.open("rb") as f:
        return sum(1 for _ in ijson.items(f, "features.item"))


def _groups(
    labels: np.ndarray,
    network: list[NetworkFeature],
    vertices: VertexSet,
    kept: dict[str, SkiArea],
    overrides: tuple[Override, ...],
) -> list[int | str]:
    groups: list[int | str] = [int(label) for label in labels]
    # Split claims (ski_areas) win over whole-area claims (at); two claims of one kind conflict.
    at_claims: dict[int, str] = {}
    split_claims: dict[int, str] = {}
    for override in overrides:
        unknown = override.ski_areas - kept.keys()
        if unknown:
            raise BuildError(
                f"override {override.key}: ski areas {', '.join(sorted(unknown))} "
                "are not in the kept OpenSkiMap data"
            )
        claimed: set[int] = set()
        if override.at:
            distances, owners = vertices.nearest(np.asarray(override.at, dtype=np.float64))
            for point, distance, owner in zip(override.at, distances, owners, strict=True):
                if distance > MAX_OVERRIDE_DISTANCE_M:
                    raise BuildError(
                        f"override {override.key}: point {list(point)} is {distance:.0f} m "
                        "from the nearest run or lift"
                    )
                claimed.add(int(labels[owner]))
        for i, feature in enumerate(network):
            for claims, hit in (
                (at_claims, int(labels[i]) in claimed),
                (split_claims, bool(override.ski_areas.intersection(feature.areas))),
            ):
                if not hit:
                    continue
                if claims.get(i, override.key) != override.key:
                    raise BuildError(
                        f"overrides {claims[i]} and {override.key} both claim {feature.id}"
                    )
                claims[i] = override.key
    for i, key in (at_claims | split_claims).items():
        groups[i] = key
    return groups


def build(
    input_dir: Path,
    output: Path,
    config: Config,
    previous: Path | None = None,
    overrides: tuple[Override, ...] = (),
    snow: SnowSource | None = None,
    snow_cover: SnowCover | None = None,
) -> BuildSummary:
    glaciers = GlacierIndex.from_file(input_dir / "glaciers.geojson")
    if len(glaciers) < config.min_glacier_outlines:
        raise BuildError(
            f"only {len(glaciers)} glacier outlines read, expected at least "
            f"{config.min_glacier_outlines}; glacier input is probably incomplete"
        )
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
            glaciers=glaciers,
            band_m=config.altitude_band_m,
            outline_simplify_m=config.outline_simplify_m,
            piste_simplify_m=config.piste_simplify_m,
            snow_cover=snow_cover or SnowCover({}),
        )
    bridging = np.fromiter((not f.off_piste for f in network), dtype=np.bool_, count=len(network))
    labels = vertices.components(len(network), config.link_tolerance_m, bridging)
    groups = _groups(labels, network, vertices, kept, overrides)
    del vertices

    totals: dict[str, float] = defaultdict(float)
    for feature in network:
        if feature.off_piste:
            continue
        for area in feature.areas:
            totals[area] += feature.km

    components: dict[int | str, Component] = defaultdict(Component)
    for group, feature in zip(groups, network, strict=True):
        components[group].add(feature)
    del network
    by_key = {o.key: o for o in overrides}
    snow = snow or SnowReliability(config.snow)

    features: list[LinkedAreaFeature] = []
    outlines: list[OutlineFeature] = []
    pistes: dict[str, str] = {}
    for group, component in components.items():
        if round(component.km, 1) < config.min_piste_km:
            component.outline_lines.clear()
            component.pistes.clear()
            continue
        override = by_key.get(group) if isinstance(group, str) else None
        shape = outline(component.outline_lines, config.outline_buffer_m, config.outline_simplify_m)
        emitted = _feature(component, kept, totals, config, snow, override, shape)
        if emitted is not None and shape is not None:
            features.append(emitted)
            area_id = emitted["properties"]["id"]
            outlines.append(_outline_feature(area_id, shape))
            pistes[area_id] = _collection(piste_features(component.pistes))
        component.outline_lines.clear()
        component.pistes.clear()
    features.sort(key=lambda f: f["properties"]["id"])
    outlines.sort(key=lambda f: f["properties"]["id"])
    missing = by_key.keys() - {f["properties"]["id"] for f in features}
    if missing:
        raise BuildError(
            f"overrides {', '.join(sorted(missing))} emitted no linked area: below "
            f"min_piste_km = {config.min_piste_km}, or split away by other overrides"
        )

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

    outlines_text = _collection(outlines)
    outlines_mb = _megabytes([outlines_text])
    if outlines_mb > config.max_outlines_mb:
        raise BuildError(
            f"outlines are {outlines_mb:.2f} MB, over max_outlines_mb = {config.max_outlines_mb}"
        )

    pistes_mb = _megabytes(pistes.values())
    if pistes_mb > config.max_pistes_mb:
        raise BuildError(
            f"piste files are {pistes_mb:.2f} MB, over max_pistes_mb = {config.max_pistes_mb}"
        )

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(_collection(features), encoding="utf-8")
    (output.parent / OUTLINES_FILENAME).write_text(outlines_text, encoding="utf-8")
    _write_pistes(output.parent / PISTES_DIRNAME, pistes)
    return BuildSummary(
        areas_read=read,
        areas_kept=len(kept),
        linked_emitted=len(features),
        linked_excluded=len(components) - len(features),
    )
