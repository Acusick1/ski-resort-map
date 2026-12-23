# Refresh the live data

The live site rebuilds on the first of every month and on every push to `main`. To rebuild it at another time, run the [Deploy workflow](../../.github/workflows/deploy.yml) by hand:

```sh
gh workflow run deploy.yml
```

Every rebuild downloads fresh OpenSkiMap data. The monthly and manual runs also download new glacier outlines, which a push doesn't.

After a change to the Overpass query in [`download-glaciers.sh`](../../.github/scripts/download-glaciers.sh) reaches `main`, run the workflow by hand to replace the [published copy of the outlines](../explanation/glacier-outlines.md).

Check the run for warnings. If Overpass was unavailable, the run succeeds but reuses the published outlines.

If the run fails, the published site stays as it was.
