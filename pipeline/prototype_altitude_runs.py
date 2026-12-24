"""PROTOTYPE - throwaway. Pistes cut by 250 m altitude band, plus lifts, for the 3D spike.

Usage: python3 pipeline/prototype_altitude_runs.py <openskimap dir> <linked-areas> <output>
"""

import json
import sys
from pathlib import Path

BAND = 250
COLOURS = {
    "novice": "green",
    "easy": "blue",
    "intermediate": "red",
    "advanced": "black",
    "expert": "black",
}
src, areas_path, out = map(Path, sys.argv[1:])

# Near a linked area: a coarse 0.25 degree grid around its pin.
near = set()
for f in json.loads(areas_path.read_text())["features"]:
    lon, lat = f["geometry"]["coordinates"]
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            near.add((int(lon * 4 // 1) + i, int(lat * 4 // 1) + j))


def lines(name):
    with (src / name).open() as fh:
        for row in fh:
            row = row.strip().rstrip(",")
            if not row.startswith('{"geometry"') and not row.startswith('{"type":"Feature"'):
                continue
            f = json.loads(row)
            g, p = f["geometry"], f["properties"]
            if g["type"] != "LineString" or p.get("status") != "operating":
                continue
            lon, lat = g["coordinates"][0][:2]
            if (lon * 4 // 1, lat * 4 // 1) in near:
                yield g["coordinates"], p


def feature(coords, props):
    pts = [[round(c[0], 5), round(c[1], 5)] for c in coords]
    return {
        "type": "Feature",
        "geometry": {"type": "LineString", "coordinates": pts},
        "properties": props,
    }


features = []
for coords, p in lines("runs.geojson"):
    if (
        "downhill" not in p["uses"]
        or p["difficulty"] not in COLOURS
        or p["grooming"] == "backcountry"
    ):
        continue
    if any(len(c) < 3 for c in coords):
        continue
    piece, band = [coords[0]], None
    for a, b in zip(coords, coords[1:], strict=False):
        e = int((a[2] + b[2]) / 2 // BAND * BAND)
        if band is not None and e != band:
            features.append(feature(piece, {"k": "run", "e": band, "d": COLOURS[p["difficulty"]]}))
            piece = [a]
        band = e
        piece.append(b)
    if band is not None:
        features.append(feature(piece, {"k": "run", "e": band, "d": COLOURS[p["difficulty"]]}))
runs = len(features)
for coords, _ in lines("lifts.geojson"):
    features.append(feature(coords, {"k": "lift"}))

out.write_text(
    json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":"))
)
print(f"{runs} run pieces, {len(features) - runs} lifts, {out.stat().st_size / 1e6:.1f} MB")
