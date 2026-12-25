<script lang="ts">
  // PROTOTYPE. What the land's colours mean, for the use case in force.
  import { landRamp, LOWLAND } from '../land'
  import type { Altitude } from '../filters'
  import { num } from '../format'
  import { aprilRamp } from './useCases'
  let { april, altitude }: { april: number | null; altitude: number } = $props()
  const steps = $derived(
    april === null
      ? landRamp(altitude as Altitude).map(([m, colour]) => ({ colour, label: num(m) }))
      : aprilRamp(april).map(([p, colour]) => ({ colour, label: `${p}%` })),
  )
</script>

<div class="legend">
  <span class="title">{april === null ? 'Height of the land, m' : 'How often April had snow, 2010–2019'}</span>
  <ol>
    {#each [{ colour: LOWLAND, label: 'below' }, ...steps] as s (s.label)}
      <li><i style:background={s.colour}></i>{s.label}</li>
    {/each}
  </ol>
</div>

<style>
  .legend { width: 100%; font-size: 0.72rem; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  .title { font-weight: 600; }
  ol { display: flex; margin: 4px 0 0; padding: 0; list-style: none; }
  li { flex: 1; min-width: 0; }
  i { display: block; height: 8px; margin-bottom: 2px; border: solid var(--control-line); border-width: 1px 0; }
  li:first-child i { border-left-width: 1px; border-radius: 4px 0 0 4px; }
  li:last-child i { border-right-width: 1px; border-radius: 0 4px 4px 0; }
</style>
