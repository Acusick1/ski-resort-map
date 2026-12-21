import json
from dataclasses import dataclass, field
from pathlib import Path

from pyproj import Geod

Coord = list[float]
Json = dict[str, object]

LON = 7.0
LAT0 = 46.0
KM_PER_DEG_LAT = Geod(ellps="WGS84").inv(LON, LAT0, LON, LAT0 + 1, radians=False)[2] / 1000
KM_PER_DEG_LON = Geod(ellps="WGS84").inv(LON, LAT0, LON + 1, LAT0, radians=False)[2] / 1000


def meridian(km: float, lon: float = LON, lat0: float = LAT0, z0: float | None = None) -> Json:
    deg = km / KM_PER_DEG_LAT
    steps = 4
    coords: list[Coord] = []
    for i in range(steps + 1):
        lat = lat0 + deg * i / steps
        point = [lon, lat]
        if z0 is not None:
            point.append(z0 - 100.0 * i)
        coords.append(point)
    return {"type": "LineString", "coordinates": coords}


def ski_area(
    id: str,
    name: str | None = None,
    *,
    downhill_km: float = 1.0,
    country: str = "FR",
    countries: list[str] | None = None,
    status: str | None = "operating",
    activities: list[str] | None = None,
    center: tuple[float, float] | None = (6.5, 45.5),
    geometry: Json | None = None,
) -> Json:
    places = [{"iso3166_1Alpha2": c} for c in (countries or [country])]
    properties: Json = {
        "id": id,
        "name": name,
        "status": status,
        "activities": ["downhill"] if activities is None else activities,
        "places": places,
        "statistics": {
            "runs": {
                "byActivity": {
                    "downhill": {
                        "byDifficulty": {
                            "easy": {"lengthInKm": downhill_km / 2},
                            "advanced": {"lengthInKm": downhill_km / 2},
                        }
                    }
                }
            }
        },
    }
    if center is not None:
        properties["viewportHint"] = {"center": list(center)}
    return {
        "type": "Feature",
        "geometry": geometry or {"type": "Point", "coordinates": [1.0, 2.0]},
        "properties": properties,
    }


def run(
    id: str,
    areas: list[str],
    geometry: Json,
    *,
    status: str | None = "operating",
    uses: list[str] | None = None,
    difficulty: str | None = None,
    grooming: str | None = None,
) -> Json:
    return {
        "type": "Feature",
        "geometry": geometry,
        "properties": {
            "id": id,
            "status": status,
            "difficulty": difficulty,
            "grooming": grooming,
            "uses": ["downhill"] if uses is None else uses,
            "skiAreas": [{"properties": {"id": a}} for a in areas],
        },
    }


def lift(id: str, areas: list[str], geometry: Json, *, status: str | None = "operating") -> Json:
    return {
        "type": "Feature",
        "geometry": geometry,
        "properties": {
            "id": id,
            "status": status,
            "skiAreas": [{"properties": {"id": a}} for a in areas],
        },
    }


def glacier(lon_min: float, lat_min: float, lon_max: float, lat_max: float) -> Json:
    ring = [
        [lon_min, lat_min],
        [lon_max, lat_min],
        [lon_max, lat_max],
        [lon_min, lat_max],
        [lon_min, lat_min],
    ]
    return {
        "type": "Feature",
        "geometry": {"type": "Polygon", "coordinates": [ring]},
        "properties": {"natural": "glacier"},
    }


def km_to_lat(km: float, lat0: float = LAT0) -> float:
    return lat0 + km / KM_PER_DEG_LAT


def end_lat(geometry: Json) -> float:
    coords = geometry["coordinates"]
    assert isinstance(coords, list)
    return float(coords[-1][1])


def metres_to_deg(metres: float) -> float:
    return metres / (KM_PER_DEG_LAT * 1000)


@dataclass
class Dataset:
    ski_areas: list[Json] = field(default_factory=list)
    runs: list[Json] = field(default_factory=list)
    lifts: list[Json] = field(default_factory=list)
    glaciers: list[Json] = field(default_factory=list)

    def write(self, directory: Path) -> Path:
        directory.mkdir(parents=True, exist_ok=True)
        for name, features in (
            ("ski_areas", self.ski_areas),
            ("runs", self.runs),
            ("lifts", self.lifts),
            ("glaciers", self.glaciers),
        ):
            collection = {"type": "FeatureCollection", "features": features}
            (directory / f"{name}.geojson").write_text(json.dumps(collection))
        return directory
