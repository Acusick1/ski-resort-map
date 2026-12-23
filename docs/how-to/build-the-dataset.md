# Build the dataset

You need [uv](https://docs.astral.sh/uv/) and Node. Run every command from `pipeline/`.

1. Download the OpenSkiMap data, about 1 GB of GeoJSON:

   ```sh
   for name in ski_areas runs lifts; do
     curl --fail --compressed --create-dirs -o "../data/openskimap/$name.geojson" \
       "https://tiles.openskimap.org/geojson/$name.geojson"
   done
   ```

2. Download the glacier outlines, about 100 MB, and convert them to GeoJSON:

   ```sh
   curl --fail --data-urlencode 'data=[out:json][timeout:300][bbox:34,-25,72,45];(way["natural"="glacier"];relation["natural"="glacier"];);out geom;' \
     -o ../data/glaciers.json https://overpass-api.de/api/interpreter
   npx --yes osmtogeojson@3.0.0-beta.5 ../data/glaciers.json > ../data/openskimap/glaciers.geojson
   ```

3. Build:

   ```sh
   uv run ski-pipeline build --input ../data/openskimap --output ../web/public/data/linked-areas.geojson
   ```

The build writes `linked-areas.geojson` and `outlines.geojson` to `web/public/data/`, where `npm run dev` picks them up.

## If the build fails

A failed build prints the reason and writes nothing. [Build failures](../reference/pipeline.md#build-failures) lists the causes.

To build from a subset of the data, lower `min_linked_areas` in [`config.toml`](../../pipeline/config.toml).
