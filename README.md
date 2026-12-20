# ski-resort-map

A free, map-first web app for choosing a ski resort in Europe, in early development. Each pin will be a linked area: the terrain you can ski between without a bus. Filters for elevation, vertical, piste km, country, ability level, snow and glacier terrain will narrow the map in place. The data comes from OpenStreetMap via OpenSkiMap, Open-Meteo and glacier outlines. The spec is [issue #1](https://github.com/Acusick1/ski-resort-map/issues/1).

## Documentation

- [Issue tracker](docs/agents/issue-tracker.md): how issues are created, claimed and closed.
- [Triage labels](docs/agents/triage-labels.md): the label vocabulary.
- [Domain docs](docs/agents/domain.md): where the glossary and ADRs live and how to use them.
- [AGENTS.md](AGENTS.md): instructions for coding agents.

## Development

### Pre-commit hooks

[`.pre-commit-config.yaml`](.pre-commit-config.yaml) runs:

- **Vale**, with the `Temporal` style in [`.vale/styles/`](.vale/styles/), on `README.md`, `AGENTS.md` and `docs/**/*.md`. It flags change narration and relative time in docs. ADRs under `docs/adr/` are exempt.
- **lychee**, offline, on every Markdown file. It checks local links and heading anchors. It runs in Docker.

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
