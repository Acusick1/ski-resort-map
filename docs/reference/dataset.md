# Dataset

The pipeline writes two GeoJSON files, licensed under the [ODbL](../../README.md#dataset). [Linked areas and ratings](../explanation/linked-areas-and-ratings.md) explains how the values are worked out.

## linked-areas.geojson

One point per linked area. `FeatureProperties` in [`build.py`](../../pipeline/src/ski_pipeline/build.py) and `AreaProperties` in [`types.ts`](../../web/src/lib/types.ts) define the properties. These need more explanation than their types give:

| Property | Meaning |
|---|---|
| `id` | See [Ids](#ids). |
| `villages` | Member villages. Only [overrides](pipeline.md#overrides) provide them. |
| `summit_elevation_m`, `base_elevation_m` | The highest and lowest points of the area's runs, lifts and connections, leaving out freeride runs and ski routes. |
| `piste_km` | Downhill runs, without freeride runs and ski routes. |
| `piste_km_by_difficulty` | See [Difficulty](#difficulty). |
| `piste_km_by_band` | See [Altitude bands](#altitude-bands). |
| `freeride_km` | Freeride runs (difficulty `freeride` or `extreme`) and ski routes (grooming `backcountry`). |
| `snow` | A rating from 1 to 5. Its `kind` is `estimate`. |
| `glacier` | Whether the area has glacier terrain. It doesn't mean summer skiing. |

### Ids

An id never depends on a name. It is the first of these that applies:

1. The override's key, when an override selects the area.
2. The smallest OpenSkiMap ski area id among the ski areas with most of their terrain in the linked area.
3. `component-<id>`, with the smallest id among the area's runs and lifts.

### Difficulty

| Colour | OpenStreetMap difficulty |
|---|---|
| green | novice |
| blue | easy |
| red | intermediate |
| black | advanced, expert |

Runs without one of these difficulties are left out, so the colours can sum to less than `piste_km`.

### Altitude bands

`piste_km_by_band` splits `piste_km` by elevation. Each key is the floor of a band in metres: with 250 m bands, `"1750"` is 1,750 to 2,000 m. `altitude_band_m` in [`config.toml`](../../pipeline/config.toml) sets the width. The app has its own copy, `ALTITUDE_BAND_M` in [`profile.ts`](../../web/src/lib/profile.ts), so change both together.

- Each segment of a run counts towards the band of its mean elevation.
- Bands at zero are omitted.
- Segments without elevation are left out, so the bands can sum to less than `piste_km`.

## outlines.geojson

One Polygon or MultiPolygon per linked area, with the area's `id` as its only property. It is the footprint of the area's downhill runs and lifts. Freeride runs, ski routes and connections don't extend it.

- Coordinates are rounded to 4 decimals, about 10 m.
- An area that an override joins from separate pieces has several parts, unless the pieces are close enough for their outlines to merge.
