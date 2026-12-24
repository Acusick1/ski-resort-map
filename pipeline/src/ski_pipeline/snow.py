from dataclasses import dataclass
from typing import Literal, Protocol

SnowKind = Literal["estimate"]


@dataclass(frozen=True)
class SnowConfig:
    reference_latitude: float
    latitude_m_per_degree: float
    min_cover_fraction: float
    bands: tuple[float, ...]
    blend_intercept: float
    blend_per_elevation_km: float
    blend_april_cover: float
    elevation_only_intercept: float
    elevation_only_per_elevation_km: float


@dataclass(frozen=True)
class SnowInputs:
    lat: float
    # Mean elevation of the pistes, weighted by length.
    elevation_m: float
    # Share of clear April satellite observations of the pistes that show snow.
    april_cover: float | None
    # Share of the piste km that april_cover describes.
    cover_fraction: float


@dataclass(frozen=True)
class SnowMetric:
    value: int
    kind: SnowKind


class SnowSource(Protocol):
    def metric(self, area: SnowInputs) -> SnowMetric: ...


class SnowReliability:
    def __init__(self, config: SnowConfig) -> None:
        self._config = config

    def score(self, area: SnowInputs) -> float:
        c = self._config
        adjusted_m = area.elevation_m + c.latitude_m_per_degree * (area.lat - c.reference_latitude)
        elevation_km = adjusted_m / 1000
        if area.april_cover is None or area.cover_fraction < c.min_cover_fraction:
            return c.elevation_only_intercept + c.elevation_only_per_elevation_km * elevation_km
        return (
            c.blend_intercept
            + c.blend_per_elevation_km * elevation_km
            + c.blend_april_cover * area.april_cover
        )

    def metric(self, area: SnowInputs) -> SnowMetric:
        score = self.score(area)
        return SnowMetric(1 + sum(score >= band for band in self._config.bands), "estimate")
