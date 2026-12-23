# Glacier outlines in deploys

The glacier outlines come from the public Overpass server, which is often overloaded and asks automated users to go easy on it. So each deploy publishes the outlines it used, and later deploys can reuse them.

- **A push to `main`** uses the published copy, and contacts Overpass only when there is none.
- **The monthly run and manual runs** download from Overpass. If that fails, they use the published copy and raise a warning.

A change to the query in [`download-glaciers.sh`](../../.github/scripts/download-glaciers.sh) therefore has no effect until you run the Deploy workflow by hand, once the change is on `main`:

```sh
gh workflow run deploy.yml
```
