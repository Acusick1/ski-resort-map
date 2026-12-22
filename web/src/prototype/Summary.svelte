<script lang="ts">
  // PROTOTYPE, throwaway. A resort at a glance, for the hover tooltip and B's card.
  import { kmAbove } from '../lib/filters'
  import { count, countryName, DIFFICULTIES, km } from '../lib/format'
  import { UNNAMED, type AreaProperties } from '../lib/types'

  let {
    area,
    altitude,
    villages = false,
  }: { area: AreaProperties; altitude: number; villages?: boolean } = $props()
</script>

<div class="summary">
  <strong>{area.name ?? UNNAMED}</strong>
  <span class="muted">{area.countries.map(countryName).join(', ')}</span>
  <span class="stats">
    <span><b>{km(area.piste_km)}</b> pistes</span>
    <span><b>{area.vertical_m === null ? '?' : count(area.vertical_m)} m</b> vertical</span>
    {#if villages}
      <span><b>{km(kmAbove(area, altitude))}</b> above {count(altitude)} m</span>
      <span><b>{count(area.lift_count)}</b> lifts</span>
      <span><b>{area.snow ? `${area.snow.value}/5` : '?'}</b> snow reliability</span>
    {/if}
  </span>
  <span class="bar">
    {#each DIFFICULTIES as d (d.key)}
      <i style:flex-grow={area.piste_km_by_difficulty[d.key]} style:background={d.colour}></i>
    {/each}
  </span>
  {#if villages && area.villages.length > 0}
    <span class="muted villages">{area.villages.join(', ')}</span>
  {/if}
</div>

<style>
  .summary {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    font-size: 0.85rem;
  }

  strong {
    padding-right: 24px;
    font-size: 1rem;
  }

  .muted {
    color: #5b6675;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
  }

  .bar {
    display: flex;
    height: 6px;
    margin-top: 4px;
    overflow: hidden;
    border-radius: 3px;
  }

  .bar i {
    flex-basis: 0;
  }

  .villages {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
