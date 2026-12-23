# ski-resort-map

A free, map-first web app for choosing a ski resort in Europe. Each pin is a linked area: the terrain you can ski between without a bus.

**Live map:** <https://acusick1.github.io/ski-resort-map/>

## Quick start

Run the app on fixture data, with the Node version in [`web/.nvmrc`](web/.nvmrc):

```sh
cd web
npm ci
mkdir -p public/data
cp e2e/fixtures/linked-areas.geojson e2e/fixtures/outlines.geojson public/data/
npm run dev
```

For real data, [build the dataset](docs/how-to/build-the-dataset.md).

## Documentation

- [Set up a clone](docs/how-to/set-up-a-clone.md)
- To correct how terrain is grouped, or an area's name or villages, edit [`overrides.toml`](pipeline/overrides.toml).

<!-- The live map's credits link to #dataset. -->
## Dataset

The map's data is derived from [OpenSkiMap](https://openskimap.org) and [OpenStreetMap](https://www.openstreetmap.org/copyright), and is licensed under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL). The files are:

- [`linked-areas.geojson`](https://acusick1.github.io/ski-resort-map/data/linked-areas.geojson), whose properties are described by `FeatureProperties` in [`build.py`](pipeline/src/ski_pipeline/build.py)
- [`outlines.geojson`](https://acusick1.github.io/ski-resort-map/data/outlines.geojson)
- [`glaciers.geojson.gz`](https://acusick1.github.io/ski-resort-map/data/glaciers.geojson.gz)

The snow-reliability ratings also use NASA satellite data: Hall, D. K. and Riggs, G. A. (2021). *MODIS/Terra Snow Cover 8-Day L3 Global 500m SIN Grid, Version 61* [Data set]. NASA National Snow and Ice Data Center Distributed Active Archive Center. <https://doi.org/10.5067/MODIS/MOD10A2.061>
