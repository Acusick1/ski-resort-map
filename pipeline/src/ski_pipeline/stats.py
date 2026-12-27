from dataclasses import dataclass, field

import numpy as np
from numpy.typing import NDArray
from shapely.geometry import LineString

from ski_pipeline.geo import segment_km, segment_midpoints
from ski_pipeline.pistes import PisteLine
from ski_pipeline.snow_cover import SnowCover

# Shares of clear April observations, in percent, that april_snow_km counts piste km at.
APRIL_SNOW_SHARES = (80, 90, 95)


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
class SnowTerrain:
    """Length-weighted sums over piste segments: elevation, and April cover at their midpoints."""

    elevation_km: float = 0.0
    elevation_sum: float = 0.0
    covered_km: float = 0.0
    snow_sum: float = 0.0
    observed_sum: float = 0.0
    # Km whose cell showed snow in at least APRIL_SNOW_SHARES[i] but not APRIL_SNOW_SHARES[i + 1]
    # percent of clear observations.
    share_km: list[float] = field(default_factory=lambda: [0.0] * len(APRIL_SNOW_SHARES))

    def add(self, lonlat: NDArray[np.float64], z: NDArray[np.float64], cover: SnowCover) -> None:
        km = segment_km(lonlat)
        mean_z = (z[:-1] + z[1:]) / 2
        known = ~np.isnan(mean_z)
        self.elevation_km += float(km[known].sum())
        self.elevation_sum += float((km * mean_z)[known].sum())
        seen = cover.at(segment_midpoints(lonlat))
        observed = seen.sum(axis=1)
        self.covered_km += float(km[observed > 0].sum())
        self.snow_sum += float((km * seen[:, 0]).sum())
        self.observed_sum += float((km * observed).sum())
        # Integers, so a cell exactly on a share counts as reaching it.
        shares = np.asarray(APRIL_SNOW_SHARES)
        reached = (seen[:, :1] * 100 >= shares * observed[:, None]).sum(axis=1)
        reached[observed == 0] = 0
        for i in range(len(APRIL_SNOW_SHARES)):
            self.share_km[i] += float(km[reached == i + 1].sum())

    def merge(self, other: "SnowTerrain") -> None:
        self.elevation_km += other.elevation_km
        self.elevation_sum += other.elevation_sum
        self.covered_km += other.covered_km
        self.snow_sum += other.snow_sum
        self.observed_sum += other.observed_sum
        for i, km in enumerate(other.share_km):
            self.share_km[i] += km

    def mean_elevation(self) -> float | None:
        return self.elevation_sum / self.elevation_km if self.elevation_km else None

    def april_cover(self) -> float | None:
        return self.snow_sum / self.observed_sum if self.observed_sum else None

    def april_snow_km(self) -> dict[int, float] | None:
        """Km with snow in at least each share of April observations. None if no km has any."""
        if not self.covered_km:
            return None
        # Summed from the highest share down, so the km never grow with the share.
        totals: dict[int, float] = {}
        running = 0.0
        for share, km in reversed(list(zip(APRIL_SNOW_SHARES, self.share_km, strict=True))):
            running += km
            totals[share] = running
        return dict(sorted(totals.items()))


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
    snow: SnowTerrain = field(default_factory=SnowTerrain)
    # Runs and lifts in metres, kept only until the outline stage has used them.
    outline_lines: list[LineString] = field(default_factory=list)
    # The same in lon/lat, for the area's piste file.
    pistes: list[PisteLine] = field(default_factory=list)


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
    snow: SnowTerrain = field(default_factory=SnowTerrain)
    outline_lines: list[LineString] = field(default_factory=list)
    pistes: list[PisteLine] = field(default_factory=list)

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
        self.snow.merge(feature.snow)
        self.outline_lines.extend(feature.outline_lines)
        self.pistes.extend(feature.pistes)
        for area in feature.areas:
            self.area_km[area] = self.area_km.get(area, 0.0) + feature.km
