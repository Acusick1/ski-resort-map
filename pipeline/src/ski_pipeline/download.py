import gzip
import shutil
import time
import urllib.request
from pathlib import Path

BASE_URL = "https://tiles.openskimap.org/geojson"
DATASETS = ("ski_areas", "runs", "lifts")
USER_AGENT = "ski-resort-map-pipeline (+https://github.com/Acusick1/ski-resort-map)"
ATTEMPTS = 3
TIMEOUT_S = 120


def _fetch(url: str, target: Path) -> None:
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip"}
    )
    partial = target.with_suffix(target.suffix + ".part")
    with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
        with partial.open("wb") as out:
            if response.headers.get("Content-Encoding") == "gzip":
                with gzip.GzipFile(fileobj=response) as decoded:
                    shutil.copyfileobj(decoded, out, length=1 << 20)
            else:
                shutil.copyfileobj(response, out, length=1 << 20)
    partial.replace(target)


def download(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for name in DATASETS:
        url = f"{BASE_URL}/{name}.geojson"
        for attempt in range(1, ATTEMPTS + 1):
            try:
                _fetch(url, dest / f"{name}.geojson")
                break
            except OSError:
                if attempt == ATTEMPTS:
                    raise
                time.sleep(2**attempt)
