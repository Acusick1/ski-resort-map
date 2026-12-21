"""Temporary: report outline file size and the four comparison areas from a real-data build."""

import gzip
import json
import sys
from pathlib import Path

import shapely
from shapely.geometry import Point, shape
from ski_pipeline.network import project

out = Path(sys.argv[1])
raw = (out / "outlines.geojson").read_bytes()
print(f"raw_mb={len(raw) / 1e6:.3f} gzip6_mb={len(gzip.compress(raw, 6)) / 1e6:.3f}")
main = json.loads((out / "linked-areas.geojson").read_text())
names = {f["properties"]["id"]: f["properties"]["name"] for f in main["features"]}
outlines = {
    f["properties"]["id"]: shape(f["geometry"]) for f in json.loads(raw)["features"]
}
print(f"areas={len(names)} outlines={len(outlines)}")
print(f"invalid={sum(not g.is_valid for g in outlines.values())}")
multi = sum(g.geom_type == "MultiPolygon" for g in outlines.values())
print(
    f"multipolygons={multi} vertices={sum(len(shapely.get_coordinates(g)) for g in outlines.values())}"
)

CHECKS = {
    "les-3-vallees": {
        "Courchevel 1850": (6.6346, 45.4147),
        "Méribel": (6.5656, 45.3967),
        "Val Thorens": (6.5800, 45.2981),
        "Les Menuires": (6.5375, 45.3236),
        "Brides-les-Bains": (6.5667, 45.4528),
        "Moûtiers": (6.5314, 45.4847),
        "Bozel": (6.6497, 45.4425),
    },
    "ski-arlberg": {
        "St. Anton": (10.2640, 47.1287),
        "Lech": (10.1420, 47.2083),
        "Zürs": (10.1683, 47.1700),
        "Warth": (10.1840, 47.2560),
        "Landeck": (10.5650, 47.1390),
    },
    "Tignes": {
        "Val d'Isère": (6.9797, 45.4486),
        "Tignes Val Claret": (6.9020, 45.4560),
        "Tignes le Lac": (6.9075, 45.4690),
        "Bourg-Saint-Maurice": (6.7690, 45.6185),
    },
    "Zermatt": {
        "Zermatt": (7.7491, 46.0207),
        "Breuil-Cervinia": (7.6300, 45.9330),
        "Valtournenche": (7.6250, 45.8780),
        "Täsch": (7.7780, 46.0690),
        "Sunnegga": (7.7720, 46.0130),
        "Gornergrat": (7.7847, 45.9837),
        "Klein Matterhorn": (7.7146, 45.9383),
    },
}


def area_km2(geometry):
    return shapely.transform(geometry, project).area / 1e6


for key, points in CHECKS.items():
    ids = [i for i in outlines if i == key] or [
        i for i, n in names.items() if n and key.lower() in n.lower()
    ]
    for area_id in ids:
        g = outlines[area_id]
        parts = len(shapely.get_parts(g))
        print(
            f"\n{area_id} ({names[area_id]}): parts={parts} area_km2={area_km2(g):.1f} "
            f"convex_hull_km2={area_km2(g.convex_hull):.1f} "
            f"vertices={len(shapely.get_coordinates(g))} "
        )
        print(f"  bounds={[round(b, 3) for b in g.bounds]}")
        metres = shapely.transform(g, project)
        hull = shapely.transform(g.convex_hull, project)
        for place, lonlat in points.items():
            p = shapely.transform(Point(lonlat), project)
            print(
                f"  {place}: {p.distance(metres):.0f} m from outline, "
                f"{p.distance(hull):.0f} m from its convex hull"
            )
