# Pipeline

## Command

Run from `pipeline/`:

```sh
uv run ski-pipeline build --input <dir> --output <file>
```

| Option | Default | Meaning |
|---|---|---|
| `--input` | required | Folder with `ski_areas.geojson`, `runs.geojson`, `lifts.geojson` and `glaciers.geojson` |
| `--output` | required | Path for the linked areas. `outlines.geojson` is written beside it. |
| `--config` | `config.toml` | Settings file |
| `--overrides` | `overrides.toml` | Overrides file |
| `--previous` | none | A published `linked-areas.geojson` to compare the number of areas with |

## Settings

[`pipeline/config.toml`](../../pipeline/config.toml) holds the thresholds, "good for" rules, glacier overlap, snow bands, outline settings and country list, with comments.

`altitude_band_m` must divide 500, so that every multiple of 500 m falls on a band edge.

## Overrides

Each table in [`pipeline/overrides.toml`](../../pipeline/overrides.toml) is one linked area. Its key becomes the area's id.

| Field | Meaning |
|---|---|
| `at` | List of `[longitude, latitude]` points. Each takes the whole automatic linked area nearest it, so several points merge areas. |
| `ski_areas` | List of OpenSkiMap ski area ids. Their runs and lifts move into this area, out of their automatic one. |
| `name` | Replaces the automatic display name. |
| `villages` | Sets the member villages. |

A table needs `at`, `ski_areas` or both. `ski_areas` claims win over `at` claims, so one override can split part of an area out while another takes the rest.

## Build failures

A failed build exits with an error and writes nothing.

| Cause | Setting |
|---|---|
| An input file is missing | |
| The settings or overrides file is invalid | |
| Too few linked areas | `min_linked_areas` |
| Too large a fall in linked areas against `--previous`, as a fraction | `max_linked_area_drop` |
| Too few glacier outlines in `glaciers.geojson` | `min_glacier_outlines` |
| Outlines file too large, in millions of bytes | `max_outlines_mb` |
| A linked area has no outline, or an invalid one | |
| An override's `at` point is more than 1 km from any run or lift | |
| An override's `ski_areas` id is not among the [ski areas the pipeline keeps](../explanation/linked-areas-and-ratings.md#linked-areas) | |
| Two overrides claim the same run or lift with the same kind of selector | |
| An override's area is too small | `min_piste_km` |
| Other overrides take all of an override's area | |
