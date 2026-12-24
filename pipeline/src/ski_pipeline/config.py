import tomllib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ski_pipeline.snow import SnowConfig

DIFFICULTIES = ("green", "blue", "red", "black")
SNOW_RATINGS = 5
LEVELS = ("beginner", "intermediate", "expert")
# Every multiple of this many metres must fall on an altitude band edge.
ALTITUDE_STEP_M = 500


@dataclass(frozen=True)
class GoodForRule:
    difficulties: frozenset[str]
    min_km: float


@dataclass(frozen=True)
class Config:
    min_piste_km: float
    link_tolerance_m: float
    min_linked_areas: int
    max_linked_area_drop: float
    min_glacier_overlap_km: float
    min_glacier_outlines: int
    snow: SnowConfig
    countries: frozenset[str]
    good_for: dict[str, GoodForRule]
    altitude_band_m: int
    outline_buffer_m: float
    outline_simplify_m: float
    max_outlines_mb: float
    piste_simplify_m: float
    max_pistes_mb: float


def _altitude_band(raw: Any) -> int:
    if isinstance(raw, bool) or not isinstance(raw, int) or raw <= 0 or ALTITUDE_STEP_M % raw:
        raise ValueError(
            f"altitude_band_m must be a whole number of metres dividing {ALTITUDE_STEP_M}"
        )
    return raw


def _good_for(raw: dict[str, Any]) -> dict[str, GoodForRule]:
    if set(raw) != set(LEVELS):
        raise ValueError(f"good_for must define exactly {', '.join(LEVELS)}")
    rules: dict[str, GoodForRule] = {}
    for level in LEVELS:
        entry = raw[level]
        difficulties = frozenset(str(d) for d in entry["difficulties"])
        if not difficulties or not difficulties <= set(DIFFICULTIES):
            raise ValueError(f"good_for.{level}.difficulties must be a subset of {DIFFICULTIES}")
        rules[level] = GoodForRule(difficulties, float(entry["min_km"]))
    return rules


def _snow(raw: dict[str, Any]) -> SnowConfig:
    bands = tuple(float(b) for b in raw["bands"])
    if len(bands) != SNOW_RATINGS - 1 or list(bands) != sorted(bands):
        raise ValueError(f"snow.bands must be {SNOW_RATINGS - 1} ascending scores")
    blend, elevation_only = raw["blend"], raw["elevation_only"]
    return SnowConfig(
        reference_latitude=float(raw["reference_latitude"]),
        latitude_m_per_degree=float(raw["latitude_m_per_degree"]),
        min_cover_fraction=float(raw["min_cover_fraction"]),
        bands=bands,
        blend_intercept=float(blend["intercept"]),
        blend_per_elevation_km=float(blend["per_elevation_km"]),
        blend_april_cover=float(blend["april_cover"]),
        elevation_only_intercept=float(elevation_only["intercept"]),
        elevation_only_per_elevation_km=float(elevation_only["per_elevation_km"]),
    )


def load_config(path: Path) -> Config:
    with path.open("rb") as f:
        raw = tomllib.load(f)
    return Config(
        min_piste_km=float(raw["min_piste_km"]),
        link_tolerance_m=float(raw["link_tolerance_m"]),
        min_linked_areas=int(raw["min_linked_areas"]),
        max_linked_area_drop=float(raw["max_linked_area_drop"]),
        min_glacier_overlap_km=float(raw["min_glacier_overlap_km"]),
        min_glacier_outlines=int(raw["min_glacier_outlines"]),
        snow=_snow(raw["snow"]),
        countries=frozenset(str(c) for c in raw["countries"]),
        good_for=_good_for(raw["good_for"]),
        altitude_band_m=_altitude_band(raw["altitude_band_m"]),
        outline_buffer_m=float(raw["outline_buffer_m"]),
        outline_simplify_m=float(raw["outline_simplify_m"]),
        max_outlines_mb=float(raw["max_outlines_mb"]),
        piste_simplify_m=float(raw["piste_simplify_m"]),
        max_pistes_mb=float(raw["max_pistes_mb"]),
    )


@dataclass(frozen=True)
class Override:
    key: str
    name: str | None
    villages: tuple[str, ...]
    at: tuple[tuple[float, float], ...]
    ski_areas: frozenset[str]


OVERRIDE_FIELDS = frozenset({"name", "villages", "at", "ski_areas"})


def load_overrides(path: Path) -> tuple[Override, ...]:
    with path.open("rb") as f:
        raw = tomllib.load(f)
    overrides: list[Override] = []
    for key, entry in raw.items():
        unknown = set(entry) - OVERRIDE_FIELDS
        if unknown:
            raise ValueError(f"override {key}: unknown fields {', '.join(sorted(unknown))}")
        at = tuple((float(lon), float(lat)) for lon, lat in entry.get("at", []))
        ski_areas = frozenset(str(a) for a in entry.get("ski_areas", []))
        if not at and not ski_areas:
            raise ValueError(f"override {key}: needs at least one of at or ski_areas")
        overrides.append(
            Override(
                key=key,
                name=entry.get("name"),
                villages=tuple(str(v) for v in entry.get("villages", [])),
                at=at,
                ski_areas=ski_areas,
            )
        )
    return tuple(overrides)
