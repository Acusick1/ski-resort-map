# Linked areas

A linked area is the terrain you can ski between without a bus. OpenSkiMap doesn't record this, so the pipeline works it out from the runs and lifts:

- Two runs or lifts are joined when an end of one is close to the other. Lines that only cross, such as a lift passing over a run, are not joined.
- Freeride runs and ski routes attach to an area they touch but never join two areas.

The grouping sometimes joins too much or too little, so [overrides](../how-to/correct-a-linked-area.md) correct it. The build fails when an override doesn't fit the data, so a stale one never silently regroups or drops an area.
