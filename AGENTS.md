# AGENTS.md

A map-first finder for European ski resorts. An offline Python pipeline in `pipeline/` (managed with `uv`) turns OpenSkiMap data into one static GeoJSON of linked areas; a Svelte + TypeScript + MapLibre GL single-page app in `web/` loads that file, and GitHub Pages hosts it. The product spec, domain terms and test seams are in [issue #1](https://github.com/Acusick1/ski-resort-map/issues/1); the tickets that build it are its sub-issues. Documentation is indexed in [README.md](README.md#documentation).

## Agent skills

### Issue tracker

GitHub Issues on `Acusick1/ski-resort-map`, added to the `Personal` project board. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
