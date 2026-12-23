# Refresh the live data

The live site rebuilds from fresh data on the first of every month. To do it sooner, run the [Deploy workflow](../../.github/workflows/deploy.yml) by hand:

```sh
gh workflow run deploy.yml
```

A manual run also downloads new glacier outlines, which a push to `main` doesn't. Run it after you change the Overpass query in [`download-glaciers.sh`](../../.github/scripts/download-glaciers.sh), to replace the [published copy](../explanation/glacier-outlines.md).

If the run fails, the published site stays as it was.
