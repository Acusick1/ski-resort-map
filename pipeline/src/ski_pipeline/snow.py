from dataclasses import dataclass
from typing import Literal, Protocol

SnowKind = Literal["estimate"]


@dataclass(frozen=True)
class SnowConfig:
    reference_latitude: float
    latitude_m_per_degree: float
    bands_m: tuple[float, ...]


@dataclass(frozen=True)
class SnowMetric:
    value: int
    kind: SnowKind


class SnowSource(Protocol):
    def metric(self, lat: float, summit_m: float, base_m: float) -> SnowMetric: ...


class ElevationSnowReliability:
    """Snow reliability from elevation, with latitude standing in for colder winters."""

    def __init__(self, config: SnowConfig) -> None:
        self._config = config

    def adjusted_mid_elevation_m(self, lat: float, summit_m: float, base_m: float) -> float:
        c = self._config
        return (summit_m + base_m) / 2 + c.latitude_m_per_degree * (lat - c.reference_latitude)

    def metric(self, lat: float, summit_m: float, base_m: float) -> SnowMetric:
        elevation = self.adjusted_mid_elevation_m(lat, summit_m, base_m)
        rating = 1 + sum(elevation >= band for band in self._config.bands_m)
        return SnowMetric(rating, "estimate")
