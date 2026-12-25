<script lang="ts">
  // PROTOTYPE. What the map's colours mean, for the use case in force.
  import { landRamp } from '../land'
  import type { Altitude } from '../filters'
  import { num } from '../format'
  import type { Ranking } from './useCases'
  let { ranking, altitude }: { ranking: Ranking; altitude: number } = $props()
  const land = $derived(landRamp(altitude as Altitude))
  const colours = $derived(ranking.scale?.colours ?? land.map(([, c]) => c))
  const labels = $derived(ranking.scale?.labels ?? land.map(([m]) => num(m)))
</script>

<div class="legend">
  <span class="title">{ranking.scale?.title ?? 'Height of the land, m'}</span>
  <ol>
    {#each colours as c, i (i)}
      <li><i style:background={c}></i>{labels[i]}</li>
    {/each}
  </ol>
</div>

<style>
  .legend { font-size: 0.72rem; color: #465160; font-variant-numeric: tabular-nums; }
  .title { font-weight: 600; }
  ol { display: flex; gap: 2px; margin: 4px 0 0; padding: 0; list-style: none; }
  li { flex: 1; min-width: 0; }
  i { display: block; height: 8px; margin-bottom: 2px; }
  li:first-child i { border-radius: 4px 0 0 4px; }
  li:last-child i { border-radius: 0 4px 4px 0; }
</style>
