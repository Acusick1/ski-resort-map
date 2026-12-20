import tomllib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

DIFFICULTIES = ("green", "blue", "red", "black")
LEVELS = ("beginner", "intermediate", "expert")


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
    countries: frozenset[str]
    good_for: dict[str, GoodForRule]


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


def load_config(path: Path) -> Config:
    with path.open("rb") as f:
        raw = tomllib.load(f)
    return Config(
        min_piste_km=float(raw["min_piste_km"]),
        link_tolerance_m=float(raw["link_tolerance_m"]),
        min_linked_areas=int(raw["min_linked_areas"]),
        max_linked_area_drop=float(raw["max_linked_area_drop"]),
        countries=frozenset(str(c) for c in raw["countries"]),
        good_for=_good_for(raw["good_for"]),
    )
