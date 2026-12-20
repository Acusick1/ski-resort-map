import tomllib
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Config:
    min_piste_km: float
    link_tolerance_m: float
    min_linked_areas: int
    countries: frozenset[str]


def load_config(path: Path) -> Config:
    with path.open("rb") as f:
        raw = tomllib.load(f)
    return Config(
        min_piste_km=float(raw["min_piste_km"]),
        link_tolerance_m=float(raw["link_tolerance_m"]),
        min_linked_areas=int(raw["min_linked_areas"]),
        countries=frozenset(str(c) for c in raw["countries"]),
    )
