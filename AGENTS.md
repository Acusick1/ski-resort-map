# AGENTS.md

A map-first finder for European ski resorts. An offline Python pipeline in `pipeline/` (managed with `uv`) turns OpenSkiMap data into one static GeoJSON of linked areas; a Svelte + TypeScript + MapLibre GL single-page app in `web/` loads that file, and GitHub Pages hosts it. The product spec, domain terms and test seams are in the Linear issue OPT-54; OPT-53 is the spec for the opening screen and its tabs, and the open tickets are its sub-issues. Documentation is indexed in [README.md](README.md#documentation).

## Documentation

Document only what a reader needs and can't get about as easily from the code, config, `--help`, error messages or the app. Prefer a comment beside the code or setting to a page. A reviewer who didn't write it must judge each addition necessary.

Group pages in `docs/` by [Diátaxis](https://diataxis.fr) type, in `how-to/`, `reference/` or `explanation/`, and link each from `README.md`. Keep `README.md` to the introduction, quick start, documentation links and data licence.

## Agent skills

### Issue tracker

Issues are tracked in Linear, team `OPT`, project "Ski resort map". Code, pull requests and CI are on GitHub. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.

### Past sessions

Before you plan, investigate, or take over work, search the team's past sessions as `docs/agents/past-sessions.md` describes, and tell the user what they say about it, even if that is nothing.
