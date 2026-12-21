<script lang="ts" module>
  export type Group = 'altitude' | 'size' | 'level' | 'snow'
</script>

<script lang="ts">
  // PROTOTYPE — filter groups. `only` renders a single group (for a quick-filter popover).
  import HistSlider from './HistSlider.svelte'
  import { ALTITUDES, kmAbove, STOPS, type Level, type ProtoArea, type ProtoFilters } from './protoData'

  let { filters = $bindable(), areas, only }: { filters: ProtoFilters; areas: ProtoArea[]; only?: Group } = $props()

  const show = (g: Group): boolean => !only || only === g
  const highValues = $derived(areas.map((a) => kmAbove(a, filters.altitude)))
  const LEVELS: [Level, string][] = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['expert', 'Expert']]
</script>

<div class="filters">
  {#if show('altitude')}
    <section>
      {#if !only}<h3>Altitude</h3>{/if}
      <div class="alt">
        Km of piste above
        <select bind:value={filters.altitude} aria-label="Altitude">
          {#each ALTITUDES as a (a)}<option value={a}>{a.toLocaleString('en')} m</option>{/each}
        </select>
      </div>
      <HistSlider label="Km above {filters.altitude.toLocaleString('en')} m" stops={STOPS.high} values={highValues}
        bind:min={filters.high} single unit=" km" />
      <p class="note">Prototype: estimated from base/summit, not real run elevations.</p>
    </section>
  {/if}

  {#if show('size')}
    <section>
      {#if !only}<h3>Size</h3>{/if}
      <HistSlider label="Piste length" stops={STOPS.piste} values={areas.map((a) => a.piste_km)}
        bind:min={filters.piste[0]} bind:max={filters.piste[1]} unit=" km" />
      <HistSlider label="Vertical" stops={STOPS.vertical} values={areas.map((a) => a.vertical_m)}
        bind:min={filters.vertical[0]} bind:max={filters.vertical[1]} unit=" m" />
    </section>
  {/if}

  {#if show('level')}
    <section>
      {#if !only}<h3>Good for</h3>{/if}
      <div class="pills">
        {#each LEVELS as [key, label] (key)}
          <button type="button" class={['pill', { on: filters.levels.includes(key) }]} aria-pressed={filters.levels.includes(key)}
            onclick={() => (filters.levels = filters.levels.includes(key) ? filters.levels.filter((l) => l !== key) : [...filters.levels, key])}>
            {label}
          </button>
        {/each}
      </div>
    </section>
  {/if}

  {#if show('snow')}
    <section>
      {#if !only}<h3>Snow</h3>{/if}
      <HistSlider label="Snow reliability (1–5 estimate)" stops={[...STOPS.snow, 6]} values={areas.map((a) => a.snow?.value ?? null)}
        bind:min={filters.snow} single unit="" lastMinStop={4} />
      <label class="check"><input type="checkbox" bind:checked={filters.glacier} /> Glacier terrain only</label>
    </section>
  {/if}
</div>

<style>
  .filters { padding: 4px 16px 8px; }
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
</style>
