# Dataset

`FeatureProperties` in [`build.py`](../../pipeline/src/ski_pipeline/build.py) lists the properties of `linked-areas.geojson`. This page covers what their names and types don't tell you.

- **`id`** is an override's key when one selects the area. Otherwise it is the smallest OpenSkiMap id among the ski areas with most of their terrain in it, or `component-<id>` when there is none. It never depends on a name.
- **`piste_km`**, elevations and outlines leave out freeride runs and ski routes. Those count only towards `freeride_km`.
- **`piste_km_by_difficulty`** can sum to less than `piste_km`, because runs without a mapped difficulty are left out.
- **`piste_km_by_band`** is keyed by the floor of each band in metres. It can also sum to less than `piste_km`: bands at zero and segments without elevation are left out.
- **`snow`** estimates how reliably snow stays, from elevation and latitude. It uses no weather data and isn't snow depth.
- **`glacier`** means glacier terrain, not summer skiing.
