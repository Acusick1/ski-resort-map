# AGENTS.md

A map-first finder for European ski resorts. An offline Python pipeline (managed with `uv`) turns OpenSkiMap, Open-Meteo and glacier data into one static GeoJSON of linked ski areas. A Svelte + TypeScript + MapLibre GL single-page app on GitHub Pages loads that file and filters it in the browser. The product spec, domain terms and test seams are in issue #1. Documentation is indexed in [README.md](README.md#documentation).

## Agent skills

### Issue tracker

GitHub Issues on `Acusick1/ski-resort-map`, added to the `Personal` project board. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
