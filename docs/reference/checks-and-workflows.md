# Checks and workflows

## Checks

| Command | Run from | Covers |
|---|---|---|
| `uv run ty check` | `pipeline/` | Python types |
| `uv run pytest` | `pipeline/` | Pipeline tests |
| `npm run check` | `web/` | Svelte and TypeScript types |
| `npm test` | `web/` | Vitest unit tests, in `*.test.ts` files beside the modules in [`web/src/lib/`](../../web/src/lib/) |
| `npm run test:e2e` | `web/` | Playwright tests in [`web/e2e/`](../../web/e2e/) |

`test:e2e` builds the site with the data in `web/e2e/fixtures/` and tests it on a desktop and a phone screen, with map tiles stubbed.

## Pre-commit hooks

[`.pre-commit-config.yaml`](../../.pre-commit-config.yaml) runs:

| Hook | Files | Checks |
|---|---|---|
| Vale | `README.md`, `AGENTS.md`, `docs/**/*.md` | Change narration and relative time, with the `Temporal` style in [`.vale/styles/`](../../.vale/styles/). ADRs under `docs/adr/` are exempt. |
| lychee | Every Markdown file | Local links and heading anchors, offline. Runs in Docker. |
| Ruff | Python files | Lint and format |

## Issue claim hook

[`.githooks/claim-issue.sh`](../../.githooks/claim-issue.sh) is an optional `post-checkout` hook. Creating a branch named `<number>-<slug>` or `issue-<number>-<slug>` assigns that issue to you.

## GitHub Actions

| Workflow | Runs on | Does |
|---|---|---|
| [Test](../../.github/workflows/test.yml) | Every push to a branch other than `main`, or by hand | The commands under [Checks](#checks) |
| [Lint](../../.github/workflows/lint.yml) | Every push to a branch other than `main`, or by hand | The pre-commit hooks on all files |
| [Deploy](../../.github/workflows/deploy.yml) | Every push to `main`, the first of every month, or by hand | Builds the dataset and the site, then publishes to GitHub Pages |

If Deploy fails, the published site stays as it was. These failures stop it:

- The OpenSkiMap download or the build fails.
- No [glacier outlines](../explanation/glacier-outlines.md) can be had, from Overpass or the published copy.

Deploy also compares its build with the published dataset, using [`--previous`](pipeline.md#command). If it can't download that dataset, it raises a warning and builds without the comparison.
