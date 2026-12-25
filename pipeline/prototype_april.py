"""PROTOTYPE, throwaway. April snow per area, from the published files.

uv run python prototype_april.py ../web/public/data
"""

import json
import sys
from itertools import pairwise
from pathlib import Path

import numpy as np

from ski_pipeline.snow_cover import SnowCover

data = Path(sys.argv[1])
cover = SnowCover.read(Path("snow-cover.csv"))
summary = {}
for area in json.loads((data / "linked-areas.geojson").read_text())["features"]:
    p = area["properties"]
    source = json.loads((data / "pistes" / f"{p['id']}.geojson").read_text())
    kms, seen = [], []
    for f in source["features"]:
        if f["properties"]["lift"]:
            continue
        for line in f["geometry"]["coordinates"]:
            a = np.array([c[:2] for c in line], float)
            points = [a[0]]
            for s, e in pairwise(a):
                d = np.hypot(
                    (e[0] - s[0]) * 111.3 * np.cos(np.radians(s[1])), (e[1] - s[1]) * 111.3
                )
                n = max(1, int(np.ceil(d / 0.1)))
                points += [s + (i / n) * (e - s) for i in range(1, n + 1)]
                kms += [d / n] * n
            pts = np.array(points)
            seen.append(cover.at((pts[:-1] + pts[1:]) / 2))
    if not kms:
        continue
    k, c = np.array(kms), np.vstack(seen)
    total = c.sum(1)
    if not total.any():
        continue
    share = c[:, 0] / np.maximum(total, 1)
    km = {
        str(t): round(float((k * (share >= t / 100)).sum() / k.sum() * p["piste_km"]), 1)
        for t in (80, 90, 95)
    }
    summary[p["id"]] = {"cover": round(float((k * c[:, 0]).sum() / (k * total).sum()), 3), "km": km}
(data / "prototype-april.json").write_text(json.dumps(summary, separators=(",", ":")))
print(len(summary))
