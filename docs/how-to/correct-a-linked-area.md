# Correct a linked area

The pipeline groups runs and lifts into linked areas automatically. When it gets one wrong, add a table to [`pipeline/overrides.toml`](../../pipeline/overrides.toml). The table's key becomes the area's id.

[Overrides](../reference/pipeline.md#overrides) describes every field.

## Merge areas

Give one `at` point, as `[longitude, latitude]`, on or near each area to join:

```toml
[ski-arlberg]
name = "Ski Arlberg"
at = [[10.16130, 47.18752], [10.26792, 47.10647]]
```

## Split an area

List the OpenSkiMap ids of the ski areas to move into an area of their own:

```toml
[my-split-area]
name = "My split area"
ski_areas = ["<OpenSkiMap ski area id>"]
```

The app's **View on OpenSkiMap** link has the id of an area's main ski area after `?obj=`. For the others, open the ski area on [OpenSkiMap](https://openskimap.org) and read the id from the address.

Another override can take the rest of the original area with an `at` point.

## Rename an area or list its villages

Select the area with one `at` point, then set `name`, `villages` or both:

```toml
[livigno-mottolino]
name = "Livigno Mottolino"
at = [[10.15461, 46.52510]]
villages = ["Livigno", "Trepalle"]
```

## Check the result

[Build the dataset](build-the-dataset.md) and open the area in the app. The build fails if an override does not fit the data.
