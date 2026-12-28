# Build the dataset

You need [uv](https://docs.astral.sh/uv/). Run every command from `pipeline/`.

1. Download the OpenSkiMap data, about 1 GB:

   ```sh
   for name in ski_areas runs lifts; do
     curl --fail --compressed --create-dirs -o "../data/openskimap/$name.geojson" \
       "https://tiles.openskimap.org/geojson/$name.geojson"
   done
   ```

2. Download the glacier outlines that the last deploy published:

   ```sh
   curl --fail https://acusick1.github.io/ski-resort-map/data/glaciers.geojson.gz \
     | gunzip > ../data/openskimap/glaciers.geojson
   ```

3. Build:

   ```sh
   uv run ski-pipeline build --input ../data/openskimap --output ../web/public/data/linked-areas.geojson
   ```

## Regenerate the snow cover

The build reads each piste's April snow cover from `snow-cover.csv`, which is committed. Regenerate it when many pistes have been added or remapped since. This downloads about 300 MB of satellite images, which it doesn't keep:

```sh
uv run ski-pipeline snow-cover --input ../data/openskimap
```

## Remake the April land tiles

The deploy serves map tiles of how often the land had snow in April from the `april-land` release. They only need remaking when their format or extent changes. This downloads about 300 MB of satellite images, which it doesn't keep:

```sh
rm -rf ../web/public/data/april-land
uv run ski-pipeline april-land --output ../web/public/data/april-land
tar -czf ../data/april-land.tar.gz -C ../web/public/data april-land
gh release upload april-land ../data/april-land.tar.gz --clobber
```

To use the published tiles locally instead:

```sh
mkdir -p ../web/public/data
curl --fail --location https://github.com/Acusick1/ski-resort-map/releases/download/april-land/april-land.tar.gz \
  | tar -xz -C ../web/public/data
```
