<script lang="ts">
  // PROTOTYPE — grouped filters that always show their values.
  import HistSlider from './HistSlider.svelte'
  import { ALTITUDES, kmAbove, STOPS, type Level, type ProtoArea, type ProtoFilters } from './protoData'

  let { filters = $bindable(), areas, compact = false }: { filters: ProtoFilters; areas: ProtoArea[]; compact?: boolean } = $props()

  const max = (xs: (number | null)[]): number => Math.max(...xs.map((x) => x ?? 0))
  const highValues = $derived(areas.map((a) => kmAbove(a, filters.altitude)))
  const LEVELS: [Level, string][] = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['expert', 'Expert']]
</script>

<div class={['filters', { compact }]}>
  <section>
    <h3>Altitude</h3>
    <div class="alt">
      Pistes above
      <select bind:value={filters.altitude} aria-label="Altitude">
        {#each ALTITUDES as a (a)}<option value={a}>{a.toLocaleString('en')} m</option>{/each}
      </select>
    </div>
    <HistSlider label="Km of piste above {filters.altitude.toLocaleString('en')} m" stops={STOPS.high} values={highValues}
      bind:lo={filters.high} unit=" km" maxActual={max(highValues)} />
    <p class="note">Prototype: estimated from base/summit, not real run elevations.</p>
  </section>

  <section>
    <h3>Size</h3>
    <HistSlider label="Piste length" stops={STOPS.piste} values={areas.map((a) => a.piste_km)}
      bind:lo={filters.piste[0]} bind:hi={filters.piste[1]} unit=" km" maxActual={max(areas.map((a) => a.piste_km))} />
    <HistSlider label="Vertical" stops={STOPS.vertical} values={areas.map((a) => a.vertical_m)}
      bind:lo={filters.vertical[0]} bind:hi={filters.vertical[1]} unit=" m" maxActual={max(areas.map((a) => a.vertical_m))} />
  </section>

  <section>
    <h3>Level</h3>
    <div class="pills">
      {#each LEVELS as [key, label] (key)}
        <button type="button" class={['pill', { on: filters.levels.includes(key) }]}
          onclick={() => (filters.levels = filters.levels.includes(key) ? filters.levels.filter((l) => l !== key) : [...filters.levels, key])}>
          {label}
        </button>
      {/each}
    </div>
  </section>

  <section>
    <h3>Snow</h3>
    <HistSlider label="Snow reliability (estimate)" stops={[...STOPS.snow, 6]} values={areas.map((a) => a.snow?.value ?? null)}
      bind:lo={filters.snow} unit=" / 5" maxActual={5} maxLo={4} />
    <label class="check"><input type="checkbox" bind:checked={filters.glacier} /> Glacier terrain only</label>
  </section>
</div>

<style>
  .filters { padding: 4px 16px 16px; }
  section { border-top: 1px solid #e6e9ed; padding-top: 10px; margin-top: 10px; }
  section:first-child { border-top: 0; margin-top: 0; }
  h3 { margin: 0 0 6px; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: #5b6673; }
  .alt { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; }
  select { font: inherit; padding: 4px 6px; border-radius: 6px; border: 1px solid #c8ced5; }
  .note { margin: -6px 0 0; font-size: 0.72rem; color: #8a6d00; }
  .pills { display: flex; gap: 6px; flex-wrap: wrap; }
  .pill { font: inherit; font-size: 0.85rem; padding: 6px 12px; border-radius: 999px; border: 1px solid #c8ced5; background: #fff; cursor: pointer; }
  .pill.on { background: #1d5fd1; border-color: #1d5fd1; color: #fff; }
  .check { display: flex; gap: 8px; align-items: center; font-size: 0.85rem; }
  .compact section { padding-top: 6px; margin-top: 6px; }
</style>
