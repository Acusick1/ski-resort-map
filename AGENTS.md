# AGENTS.md

A map-first finder for European ski resorts, not yet implemented. The planned design is an offline Python pipeline (managed with `uv`) that turns OpenSkiMap, Open-Meteo and glacier data into one static GeoJSON of linked areas, and a Svelte + TypeScript + MapLibre GL single-page app on GitHub Pages that loads that file and filters it in the browser. The product spec, domain terms and test seams are in [issue #1](https://github.com/Acusick1/ski-resort-map/issues/1); the tickets that build it are its sub-issues. Documentation is indexed in [README.md](README.md#documentation).

## Agent skills

### Issue tracker

GitHub Issues on `Acusick1/ski-resort-map`, added to the `Personal` project board. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
