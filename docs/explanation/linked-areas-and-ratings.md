# Linked areas and ratings

How the pipeline turns OpenSkiMap runs and lifts into the areas on the map. The settings named here are in [`pipeline/config.toml`](../../pipeline/config.toml).

## Linked areas

A linked area is the terrain you can ski between without a bus. The pipeline builds it in three steps:

1. Keep the runs and lifts of operating downhill ski areas in the configured `countries`.
2. Join two of them when an end of one is within `link_tolerance_m` of the other. Lines that only cross, such as a lift passing over a run, are not joined.
3. Leave out areas with less than `min_piste_km` of piste.

Connections are OpenSkiMap runs that link terrain without being pistes. They join areas but add no piste km.

Freeride runs and ski routes attach to a linked area they touch but never join two areas.

The automatic grouping sometimes joins too much or too little, so [overrides](../how-to/correct-a-linked-area.md) correct it. The build fails when an override doesn't fit the data, so a stale one never silently regroups or drops an area.

## Altitude

A linked area's base and summit are its lowest and highest points, leaving out freeride runs and ski routes. Neither says how much of the skiing is high up. The altitude bands do: they split piste km by elevation.

Every multiple of 500 m is a band edge, so km above such an altitude can be read from whole bands.

## Snow reliability

The rating estimates how reliably snow stays, not how deep it is. It uses no weather data. It bands the area's mean elevation, adjusted for latitude:

```text
(summit + base) / 2 + latitude_m_per_degree × (latitude − reference_latitude)
```

The `[snow]` table holds the parameters and the bands.

## Glacier terrain

An area has glacier terrain when at least `min_glacier_overlap_km` of its downhill runs and lifts, combined, lie inside OpenStreetMap `natural=glacier` outlines. Freeride runs, ski routes and connections don't count.

The flag means glacier terrain, not summer skiing.

## Good for

An area is good for a level when it has enough piste km at that level's difficulties. The `[good_for]` tables set the difficulties and the distance.

## Outlines

An outline is made from the area's downhill runs and lifts. They are widened by `outline_buffer_m` and merged, then holes are filled and the shape is simplified by `outline_simplify_m`.

Outlines are in a file of their own so that the main dataset stays small and the app can load them after first paint.

## Guards against bad data

The build stops when it gets far fewer areas or glacier outlines than expected. A broken download or a cut-short Overpass response therefore never replaces the live map. [Build failures](../reference/pipeline.md#build-failures) lists the guards.
