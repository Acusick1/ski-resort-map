from dataclasses import dataclass, field

import numpy as np
from numpy.typing import NDArray
from shapely.geometry import LineString


@dataclass(slots=True)
class Centroid:
    lon_sum: float = 0.0
    lat_sum: float = 0.0
    count: int = 0

    def add(self, lonlat: NDArray[np.float64]) -> None:
        self.lon_sum += float(lonlat[:, 0].sum())
        self.lat_sum += float(lonlat[:, 1].sum())
        self.count += len(lonlat)

    def merge(self, other: "Centroid") -> None:
        self.lon_sum += other.lon_sum
        self.lat_sum += other.lat_sum
        self.count += other.count

    def mean(self) -> tuple[float, float] | None:
        if not self.count:
            return None
        return (self.lon_sum / self.count, self.lat_sum / self.count)


@dataclass(slots=True)
class ElevationRange:
    min_z: float | None = None
    max_z: float | None = None

    def add(self, z: float) -> None:
        self.min_z = z if self.min_z is None else min(self.min_z, z)
        self.max_z = z if self.max_z is None else max(self.max_z, z)

    def merge(self, other: "ElevationRange") -> None:
        if other.min_z is not None and other.max_z is not None:
            self.add(other.min_z)
            self.add(other.max_z)


@dataclass(slots=True)
class NetworkFeature:
    id: str
    areas: tuple[str, ...]
    km: float
    is_lift: bool
    elevation: ElevationRange
    centroid: Centroid
    difficulty: str | None = None
    off_piste: bool = False
    glacier_km: float = 0.0
    band_km: dict[int, float] = field(default_factory=dict)
    # Runs and lifts in metres, kept only until the outline stage has used them.
    outline_lines: list[LineString] = field(default_factory=list)


@dataclass
class Component:
    first_id: str | None = None
    km: float = 0.0
    lifts: int = 0
    elevation: ElevationRange = field(default_factory=ElevationRange)
    centroid: Centroid = field(default_factory=Centroid)
    area_km: dict[str, float] = field(default_factory=dict)
    difficulty_km: dict[str, float] = field(default_factory=dict)
    off_piste_km: float = 0.0
    glacier_km: float = 0.0
    band_km: dict[int, float] = field(default_factory=dict)
    outline_lines: list[LineString] = field(default_factory=list)

    def add(self, feature: NetworkFeature) -> None:
        if feature.off_piste:
            self.off_piste_km += feature.km
            return
        if self.first_id is None or feature.id < self.first_id:
            self.first_id = feature.id
        self.km += feature.km
        self.glacier_km += feature.glacier_km
        self.lifts += feature.is_lift
        self.elevation.merge(feature.elevation)
        self.centroid.merge(feature.centroid)
        if feature.difficulty is not None:
            self.difficulty_km[feature.difficulty] = (
                self.difficulty_km.get(feature.difficulty, 0.0) + feature.km
            )
        for band, km in feature.band_km.items():
            self.band_km[band] = self.band_km.get(band, 0.0) + km
        self.outline_lines.extend(feature.outline_lines)
        for area in feature.areas:
            self.area_km[area] = self.area_km.get(area, 0.0) + feature.km
