# Glacier outlines in deploys

The glacier outlines come from OpenStreetMap through the public Overpass server. That server is often overloaded and asks automated users to go easy on it, so the Deploy workflow keeps its own copy.

Each deploy publishes the outlines it used at <https://acusick1.github.io/ski-resort-map/data/glaciers.geojson.gz>, once the build has passed on them. The file is about 11 MB of OpenStreetMap data under the ODbL.

## Which source a deploy uses

[`download-glaciers.sh`](../../.github/scripts/download-glaciers.sh) chooses:

| Deploy started by | First choice | Fallback |
|---|---|---|
| Push to `main` | Published copy | Overpass |
| Monthly schedule, or by hand | Overpass | Published copy |

Overpass can answer successfully with an incomplete result, which it marks with a `remark`. The script treats such an answer, or an invalid one, as a failure.

When it falls back to the published copy, the workflow raises a warning with the date of that copy's OpenStreetMap data. With neither source, the workflow fails.

Because a push reuses the published copy, a change to the Overpass query takes effect only after you [run the workflow by hand](../how-to/refresh-the-live-data.md).
