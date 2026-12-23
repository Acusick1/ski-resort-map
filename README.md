# ski-resort-map

A free, map-first web app for choosing a ski resort in Europe. Each pin is a linked area: the terrain you can ski between without a bus.

**Live map:** <https://acusick1.github.io/ski-resort-map/>

## Quick start

Run the app on a small set of fixture data. This needs Node, in the version given by [`web/.nvmrc`](web/.nvmrc).

```sh
cd web
npm ci
mkdir -p public/data
cp e2e/fixtures/linked-areas.geojson e2e/fixtures/outlines.geojson public/data/
npm run dev
```

Open the address it prints. For real data, [build the dataset](docs/how-to/build-the-dataset.md).

## Repository layout

- [`pipeline/`](pipeline/): offline Python pipeline that turns OpenSkiMap data into the dataset.
- [`web/`](web/): Svelte app that displays it, hosted on GitHub Pages.

## Documentation

**How-to guides**

- [Set up a clone](docs/how-to/set-up-a-clone.md): install the hooks and run the checks.
- [Build the dataset](docs/how-to/build-the-dataset.md): download the source data and run the pipeline.
- [Correct a linked area](docs/how-to/correct-a-linked-area.md): merge, split or rename areas.
- [Refresh the live data](docs/how-to/refresh-the-live-data.md): rebuild and publish without a code change.

**Reference**

- [App](docs/reference/app.md): what the map, list, filters and URL do.
- [Dataset](docs/reference/dataset.md): the published files and what their values mean.
- [Pipeline](docs/reference/pipeline.md): command options, overrides format and build failures.
- [Checks and workflows](docs/reference/checks-and-workflows.md): tests, hooks and GitHub Actions.

**Explanation**

- [Linked areas and ratings](docs/explanation/linked-areas-and-ratings.md): how terrain is grouped, measured and rated.
- [Glacier outlines in deploys](docs/explanation/glacier-outlines.md): why each deploy publishes its own copy.

**Working on the project**

- [Issue tracker](docs/agents/issue-tracker.md): how issues are created, claimed and closed.
- [Triage labels](docs/agents/triage-labels.md): the label vocabulary.
- [Domain docs](docs/agents/domain.md): where the glossary and ADRs live and how to use them.
- [AGENTS.md](AGENTS.md): instructions for coding agents.

## Dataset

The map's data is derived from [OpenSkiMap](https://openskimap.org) and [OpenStreetMap](https://www.openstreetmap.org/copyright), and is licensed under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL). The files are [`linked-areas.geojson`](https://acusick1.github.io/ski-resort-map/data/linked-areas.geojson) and [`outlines.geojson`](https://acusick1.github.io/ski-resort-map/data/outlines.geojson).
