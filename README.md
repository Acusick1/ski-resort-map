# ski-resort-map

A free, map-first web app for choosing a ski resort in Europe, live at <https://acusick1.github.io/ski-resort-map/>. Each pin is a linked area: the terrain you can ski between without a bus. A pin's area is in proportion to its piste km, and all pins shrink and grow together with the zoom. A pin that would overlap a larger one is hidden until you zoom in far enough, though its area stays in the list, and pointing at or opening its row shows the pin. Up to 25 of the areas in view get a name, the open area first and then the largest, where there is room beside the pin. Areas that don't match the filters stay as faint grey dots. A list beside the map shows the matching areas in view, sorted by piste km, vertical, km of piste above the chosen altitude, snow reliability or name, and follows the map as it moves. Hovering a pin or a list row shows the area's outline. Hovering a pin with a mouse also shows a tooltip with the area's name, countries, piste km, vertical and difficulty bar, unless the area is open; the grey dots have the tooltip too, but nothing else. Clicking a pin or a row opens the area's detail in the list, under its row, or above the list when it has no row there. The map pans only if the pin is out of sight, and the list keeps its areas until you move the map or zoom to the area. Clicking the open area's pin, or pressing Z in its row or detail, zooms to it: the outline fits into the part of the map the panel leaves visible. So a double click on a pin opens the area and zooms to it. The detail shows the area's countries, glacier terrain, the levels it is good for, its member villages, piste km, km above the chosen altitude, vertical, lift count, freeride km, a snow-reliability rating, an altitude profile of piste km per 250 m band, and its difficulty breakdown. Clicking the row again, the × that a detail above the list has, the browser's Back button and Escape close it; after zooming to the area, that returns the map to its earlier view unless you have moved it since. On a screen up to 640 px wide the panel is a bottom sheet that rests at peek, half or full height: drag its header, or tap the grabber to step through them. While an area is open there, the search box, filters and sort are hidden to give its detail the space. The list keeps its map view while the sheet is full. A search box finds an area by its name or the name of one of its villages and opens its detail. Filters narrow the map by km of piste above a chosen altitude, piste km, vertical, snow reliability, glacier terrain, country and "good for" level. The filters sit between the search box and the list, one row each, showing what they are set to. The levels are toggles in their row; every other row expands to its controls, one at a time, and has a × once it is set. The Filters heading collapses the section to one line that lists the active filters, which is how a phone starts and how it shows them unless the sheet is full. Each range slider draws a histogram, steps through non-linear stops and has boxes that take values between the stops. The histograms cover all areas, except that the km-above one leaves out areas with nothing above the chosen altitude; those areas still match until a minimum is set. The URL carries the filters, the sort, the open area and the map view so a view can be shared as a link. A link to an area frames that area's outline, whatever map view it carries. The data comes from OpenStreetMap via OpenSkiMap.

## Dataset

The data behind the map is free to download and reuse under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL). It is derived from [OpenSkiMap](https://openskimap.org) and [OpenStreetMap](https://www.openstreetmap.org/copyright). It is rebuilt at least every month. There are two files:

- [`linked-areas.geojson`](https://acusick1.github.io/ski-resort-map/data/linked-areas.geojson): one point per linked area, with its piste km, elevations, lifts and ratings.
- [`outlines.geojson`](https://acusick1.github.io/ski-resort-map/data/outlines.geojson): the outline of each area's skiable terrain.

[Pipeline](#pipeline) describes how the values are worked out.

## Documentation

- [Issue tracker](docs/agents/issue-tracker.md): how issues are created, claimed and closed.
- [Triage labels](docs/agents/triage-labels.md): the label vocabulary.
- [Domain docs](docs/agents/domain.md): where the glossary and ADRs live and how to use them.
- [AGENTS.md](AGENTS.md): instructions for coding agents.

## Development

The repo has two parts: an offline Python pipeline in [`pipeline/`](pipeline/) that turns OpenSkiMap data into `linked-areas.geojson`, and the Svelte app in [`web/`](web/) that displays it. The [Deploy workflow](.github/workflows/deploy.yml) runs both on every push to `main`, on the first of every month to pick up fresh OpenSkiMap data and glacier outlines, and on manual dispatch, and publishes the site to GitHub Pages. If the OpenSkiMap download or the build fails, or no [glacier outlines](#glacier-outlines-in-deploys) can be had, the workflow fails and the published site stays as it was. The [Test workflow](.github/workflows/test.yml) runs `ty check`, `pytest`, `npm run check`, `npm test` and `npm run test:e2e` on every push to a branch other than `main`.

### Pipeline

Requires [uv](https://docs.astral.sh/uv/). From `pipeline/`:

```sh
for name in ski_areas runs lifts; do
  curl --fail --compressed --create-dirs -o "../data/openskimap/$name.geojson" \
    "https://tiles.openskimap.org/geojson/$name.geojson"
done
curl --fail --data-urlencode 'data=[out:json][timeout:300][bbox:34,-25,72,45];(way["natural"="glacier"];relation["natural"="glacier"];);out geom;' \
  -o ../data/glaciers.json https://overpass-api.de/api/interpreter
npx --yes osmtogeojson@3.0.0-beta.5 ../data/glaciers.json > ../data/openskimap/glaciers.geojson
uv run ski-pipeline build --input ../data/openskimap --output ../web/public/data/linked-areas.geojson
uv run pytest
uv run ty check
```

The OpenSkiMap download is about 1 GB of GeoJSON; the glacier outlines are about 100 MB. Thresholds, the "good for" rules, the glacier overlap, the snow bands and the country list are in [`pipeline/config.toml`](pipeline/config.toml). `build` exits with an error, writing nothing, when it emits fewer linked areas than `min_linked_areas`, so a broken download never deploys an empty map; lower it when building from a data subset. Given `--previous <published.geojson>`, it also fails when it emits more than `max_linked_area_drop` (a fraction) fewer linked areas than that dataset; the Deploy workflow passes the published dataset.

Grouping runs and lifts into linked areas is automatic, and [`pipeline/overrides.toml`](pipeline/overrides.toml) corrects it. Each table is one linked area, selected by `at` points (each takes the whole automatic linked area nearest it, so several points merge areas) and by `ski_areas` (OpenSkiMap ski area ids whose runs and lifts move into it, splitting them out of their automatic area). `name` replaces the automatic display name and `villages` sets the member villages, which only overrides provide. `ski_areas` claims win over `at` claims, so an override can split part of an area out while another takes the rest. `build` fails when an `at` point is more than 1 km from any run or lift, a `ski_areas` id is missing from the kept data, two overrides claim the same run or lift with the same kind of selector, or an override's area falls below `min_piste_km`, so a stale override never silently regroups or drops an area. Pass `--overrides <file>` to use another file.

A linked area has glacier terrain when at least `min_glacier_overlap_km` of its downhill runs and lifts, combined, lie inside an OpenStreetMap `natural=glacier` outline. Freeride runs, ski routes and connections do not count. The flag means glacier terrain, not summer skiing. `build` fails when `glaciers.geojson` holds fewer than `min_glacier_outlines` outlines, so a truncated Overpass response never deploys.

Its snow reliability is a rating from 1 to 5, kind `estimate`, banded from the latitude-adjusted mean elevation `(summit + base) / 2 + latitude_m_per_degree × (latitude − reference_latitude)`. It estimates how reliably snow stays, not how deep it is, and uses no weather data. The parameters are in the `[snow]` table of `pipeline/config.toml`.

A linked area's id is its override key when an override selects it. Otherwise it is the smallest OpenSkiMap ski area id among the ski areas with most of their terrain in it, or `component-<run id>` when no ski area has; it never depends on names.

Piste km are split by OSM difficulty into green (novice), blue (easy), red (intermediate) and black (advanced and expert). Freeride runs (difficulty `freeride` or `extreme`) and ski routes (grooming `backcountry`) count towards `freeride_km` instead of piste km. They attach to a linked area they touch but never join two areas.

`piste_km_by_band` splits the same piste km by elevation. Each segment of a downhill run counts towards the band of its mean elevation, keyed by the band floor in metres (`"1750"` is 1,750 to 2,000 m). Bands are `altitude_band_m` wide, which must divide 500 so that any multiple of 500 m falls on a band edge and km above it can be read from whole bands. Bands at zero are omitted, and segments without elevation are left out, so the bands can sum to less than `piste_km`. A linked area's base elevation is its lowest run, so the bands say how much of an area is high up where base and summit cannot.

`build` also writes `outlines.geojson` beside the `--output` file: one feature per linked area, keyed by its `id` in `properties.id`, whose (Multi)Polygon geometry is the footprint of its skiable terrain. The footprint is the area's downhill runs and lifts, buffered by `outline_buffer_m`, unioned, with holes filled and simplified by `outline_simplify_m`; freeride runs, ski routes and connections do not extend it. Coordinates are rounded to 4 decimals, about 10 m. An area made of separate pieces, joined by an override, keeps one part per piece. The file is separate so the main dataset stays small and the app can load outlines after first paint. It is derived from OpenStreetMap data and published under the same ODbL terms as `linked-areas.geojson`. `build` fails when a linked area has no outline or the file is over `max_outlines_mb` (millions of bytes).

#### Glacier outlines in deploys

The public Overpass server is often overloaded and asks automated users to go easy on it, so the Deploy workflow keeps its own copy of the outlines. Each deploy publishes the outlines it used at <https://acusick1.github.io/ski-resort-map/data/glaciers.geojson.gz> (about 11 MB, OpenStreetMap data under the ODbL), after `build` has passed on them. [`download-glaciers.sh`](.github/scripts/download-glaciers.sh) chooses the source:

- **On a push to `main`**, it uses the published copy, and contacts Overpass only when there is no usable copy.
- **On the monthly run and on manual dispatch**, it downloads from Overpass. If that fails, or the answer is invalid or carries a `remark`, it uses the published copy and raises a workflow warning with the date of the copy's OSM data.

With neither source, the workflow fails. After changing the Overpass query, run the workflow manually to replace the published copy.

### Web app

Requires Node (version in [`web/.nvmrc`](web/.nvmrc)). From `web/`, after building the data file as above:

```sh
npm ci
npm run dev
npm run check
npm test
npm run test:e2e
```

Without a real build, copy the fixture data into place to run `npm run dev`:

```sh
mkdir -p public/data
cp e2e/fixtures/linked-areas.geojson e2e/fixtures/outlines.geojson public/data/
```

`npm test` runs the Vitest unit tests of the filter-state module in [`web/src/lib/filters.ts`](web/src/lib/filters.ts), the name search in [`web/src/lib/search.ts`](web/src/lib/search.ts), the list's viewport scoping and sorting in [`web/src/lib/results.ts`](web/src/lib/results.ts), the pins' sizes, hiding and names in [`web/src/lib/pins.ts`](web/src/lib/pins.ts), the slider stops and histogram in [`web/src/lib/stops.ts`](web/src/lib/stops.ts), the altitude profile in [`web/src/lib/profile.ts`](web/src/lib/profile.ts), outline bounds in [`web/src/lib/outlines.ts`](web/src/lib/outlines.ts), the phone sheet's snap points in [`web/src/lib/sheet.ts`](web/src/lib/sheet.ts), the pin tooltip's placement in [`web/src/lib/tooltip.ts`](web/src/lib/tooltip.ts), and the query-string encoding and the open area's history entries in [`web/src/lib/url.ts`](web/src/lib/url.ts). `test:e2e` builds the site with fixture data from `web/e2e/fixtures/` and runs the Playwright tests against it, on a desktop and a phone screen, with map tiles stubbed. Install its browser once with `npx playwright install chromium`.

### Pre-commit hooks

[`.pre-commit-config.yaml`](.pre-commit-config.yaml) runs:

- **Vale**, with the `Temporal` style in [`.vale/styles/`](.vale/styles/), on `README.md`, `AGENTS.md` and `docs/**/*.md`. It flags change narration and relative time in docs. ADRs under `docs/adr/` are exempt.
- **lychee**, offline, on every Markdown file. It checks local links and heading anchors. It runs in Docker.
- **Ruff** lint and format on Python files.

The [Lint workflow](.github/workflows/lint.yml) runs the same hooks on every push to a branch other than `main`.

Install the hooks in a clone:

```sh
uvx pre-commit install
```

### Issue claim hook

[`.githooks/claim-issue.sh`](.githooks/claim-issue.sh) is a `post-checkout` hook. Creating a branch named `<number>-<slug>` or `issue-<number>-<slug>` assigns issue `<number>` to you. Install it in a clone:

```sh
ln -s ../../.githooks/claim-issue.sh "$(git rev-parse --git-common-dir)/hooks/post-checkout"
```
