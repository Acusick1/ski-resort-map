# AGENTS.md

A map-first finder for European ski resorts. An offline Python pipeline in `pipeline/` (managed with `uv`) turns OpenSkiMap data into one static GeoJSON of linked areas; a Svelte + TypeScript + MapLibre GL single-page app in `web/` loads that file, and GitHub Pages hosts it. The product spec, domain terms and test seams are in [issue #1](https://github.com/Acusick1/ski-resort-map/issues/1); the tickets that build it are its sub-issues. Documentation is indexed in [README.md](README.md#documentation).

## Documentation

Docs follow [Diátaxis](https://diataxis.fr). Each page has one purpose, and its folder says which:

- `docs/how-to/`: steps to reach a goal.
- `docs/reference/`: facts to look up. UI behaviour that isn't evident from using the app goes in `docs/reference/app.md`.
- `docs/explanation/`: how something works and why.

Keep `README.md` to the introduction, quick start, repository layout, docs index and data licence, and add each new page to its index. Keep its `Dataset` heading: the live map's credits link to it.

Document only what a reader needs and can't get from the code, config, `--help`, error messages or the app itself. Update or delete an existing page before adding one.

Write paragraphs of at most three sentences, and use a list or table for parallel facts. Name a setting and link to the file that holds its value.

## Agent skills

### Issue tracker

GitHub Issues on `Acusick1/ski-resort-map`, added to the `Personal` project board. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
