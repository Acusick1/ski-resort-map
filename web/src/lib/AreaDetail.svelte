<script lang="ts">
  // An area's detail. On a phone it covers the sheet; on desktop it opens under the area's row in the
  // results list, or above the list when the area has no row.
  import { kmAbove } from './filters'
  import { count, countryName, DIFFICULTIES, km, LEVEL_LABELS } from './format'
  import { altitudeProfile } from './profile'
  import { UNNAMED, type AreaProperties } from './types'

  let {
    area,
    altitude,
    place,
    onclose,
    onzoom,
  }: {
    area: AreaProperties
    altitude: number
    place: 'sheet' | 'row' | 'above'
    onclose: () => void
    // Shows a button that zooms to the area.
    onzoom?: () => void
  } = $props()

  // The row names the area itself, so there the detail has no heading.
  let heading = $state<HTMLHeadingElement>()

  export function focusHeading(): void {
    heading?.focus()
  }

  const metres = (value: number | null): string => (value === null ? 'Unknown' : `${count(value)} m`)

  const stats = $derived([
    { label: 'Pistes', value: km(area.piste_km) },
    { label: `Above ${count(altitude)} m`, value: km(kmAbove(area, altitude)) },
    { label: 'Vertical', value: metres(area.vertical_m) },
    { label: 'Lifts', value: count(area.lift_count) },
    { label: 'Freeride', value: km(area.freeride_km) },
    { label: 'Snow reliability (estimate)', value: area.snow ? `${area.snow.value} / 5` : 'Unknown' },
  ])

  const profile = $derived(altitudeProfile(area.piste_km_by_band, altitude))
  const peak = $derived(Math.max(...profile.map((b) => b.km)))

  const difficultyTotal = $derived(
    DIFFICULTIES.reduce((sum, d) => sum + area.piste_km_by_difficulty[d.key], 0),
  )
</script>

{#snippet name()}
  <h2 tabindex="-1" bind:this={heading}>{area.name ?? UNNAMED}</h2>
{/snippet}

<aside class={['detail', place]} aria-label="Area details">
  {#if place !== 'row'}
    <div class="top">
      {#if place === 'sheet'}
        <button type="button" class="back" onclick={onclose}>← Back to results</button>
      {:else}
        {@render name()}
      {/if}
      <button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
    </div>
    {#if place === 'sheet'}{@render name()}{/if}
    <p class="countries">{area.countries.map(countryName).join(', ')}</p>
  {/if}

  {#if onzoom}
    <button type="button" class="zoom" onclick={onzoom}>Zoom to area</button>
  {/if}

  {#if area.glacier || area.good_for.length > 0}
    <ul class="badges" aria-label="Badges">
      {#if area.glacier}<li class="glacier">Glacier terrain</li>{/if}
      {#each area.good_for as level (level)}<li>Good for {LEVEL_LABELS[level]}</li>{/each}
    </ul>
  {/if}

  {#if area.villages.length > 0}
    <ul class="villages" aria-label="Villages">
      {#each area.villages as village (village)}<li>{village}</li>{/each}
    </ul>
  {/if}

  <dl class="stats">
    {#each stats as stat (stat.label)}
      <div>
        <dt>{stat.label}</dt>
        <dd>{stat.value}</dd>
      </div>
    {/each}
  </dl>
  {#if area.snow}
    <p class="note">Snow reliability is estimated from elevation and latitude. It is not snow depth.</p>
  {/if}

  <h3>Altitude profile</h3>
  {#if profile.length > 0}
    <figure class="profile" aria-label="Piste km by altitude">
      <p class="end">Summit {metres(area.summit_elevation_m)}</p>
      <ol>
        {#each profile as band (band.floor)}
          <li class={{ above: band.above }}>
            <span class="alt">{count(band.floor)} m</span>
            <span class="track"><span class="fill" style:width="{peak > 0 ? (band.km / peak) * 100 : 0}%"></span></span>
            <span class="km">{km(band.km)}</span>
          </li>
        {/each}
      </ol>
      <p class="end">Base {metres(area.base_elevation_m)}</p>
      <figcaption>Bands from {count(altitude)} m up are highlighted.</figcaption>
    </figure>
  {:else}
    <p class="note">No piste altitude data for this area.</p>
  {/if}

  {#if difficultyTotal > 0}
    <h3>Difficulty</h3>
    <div class="bar" role="img" aria-label="Difficulty breakdown">
      {#each DIFFICULTIES as d (d.key)}
        <span style:flex-grow={area.piste_km_by_difficulty[d.key]} style:background={d.colour}></span>
      {/each}
    </div>
    <ul class="legend">
      {#each DIFFICULTIES as d (d.key)}
        <li><i style:background={d.colour}></i>{d.label} {km(area.piste_km_by_difficulty[d.key])}</li>
      {/each}
    </ul>
  {/if}

  <a class="source" href={area.openskimap_url} target="_blank" rel="noopener">View on OpenSkiMap</a>
</aside>

<style>
  .detail {
    box-sizing: border-box;
    padding: 0 16px 16px;
    background: #fff;
  }

  .sheet {
    position: absolute;
    /* Up into the space the count leaves in the sheet's header. */
    inset: -16px 0 0;
    z-index: 3;
    overflow-y: auto;
  }

  .row {
    padding: 8px 8px 16px;
  }

  /* Scrolls on its own, so the list below keeps its place. */
  .above {
    flex: 0 1 auto;
    min-height: 0;
    max-height: max(60%, 200px);
    overflow-y: auto;
    border-bottom: 1px solid #c5cdd8;
  }

  .top {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0 -16px;
    padding: 0 8px 0 16px;
    background: #fff;
  }

  .back {
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: #1d5fd1;
    font: inherit;
    cursor: pointer;
  }

  .close {
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    font-size: 1.75rem;
    line-height: 1;
    cursor: pointer;
  }

  .close:hover {
    background: #eef1f5;
  }

  .zoom {
    width: 100%;
    min-height: 36px;
    margin-bottom: 8px;
    border: 1px solid #1d5fd1;
    border-radius: 8px;
    background: #fff;
    color: #1d5fd1;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }

  .zoom:hover {
    background: #eef3fc;
  }

  h2 {
    margin: 4px 0 0;
    font-size: 1.25rem;
  }

  h3 {
    margin: 16px 0 8px;
    color: #5b6675;
    font-size: 0.8rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .countries {
    margin: 4px 0 8px;
    color: #5b6675;
  }

  .badges,
  .villages,
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0 0 8px;
    padding: 0;
    list-style: none;
  }

  .badges li {
    padding: 2px 10px;
    border-radius: 999px;
    background: #eef0f3;
    color: #33404d;
    font-size: 0.8rem;
  }

  .badges .glacier {
    background: #e0f2f7;
    color: #0d5466;
  }

  .villages li {
    padding: 3px 8px;
    border-radius: 6px;
    background: #f3f5f7;
    font-size: 0.85rem;
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin: 12px 0;
  }

  .stats div {
    padding: 8px;
    border-radius: 8px;
    background: #f6f8fa;
  }

  dt {
    color: #5b6675;
    font-size: 0.75rem;
  }

  dd {
    margin: 2px 0 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .note {
    margin: 0 0 8px;
    color: #5b6675;
    font-size: 0.85rem;
  }

  .profile {
    margin: 0;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }

  .profile ol {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 2px 0;
    padding: 0;
    list-style: none;
  }

  .profile li {
    display: grid;
    grid-template-columns: 56px 1fr 64px;
    align-items: center;
    gap: 6px;
  }

  .alt,
  .km {
    color: #5b6675;
  }

  .km {
    white-space: nowrap;
  }

  .alt {
    text-align: right;
  }

  .track {
    height: 10px;
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: 0 2px 2px 0;
    background: #c5cdd8;
  }

  .above .fill {
    background: #1d5fd1;
  }

  .above .alt,
  .above .km {
    color: #1b2430;
    font-weight: 600;
  }

  .end {
    margin: 0;
    padding-left: 62px;
    color: #33404d;
    font-weight: 600;
  }

  figcaption {
    margin-top: 4px;
    color: #5b6675;
  }

  .bar {
    display: flex;
    height: 12px;
    overflow: hidden;
    border-radius: 6px;
  }

  .bar span {
    flex-basis: 0;
  }

  .legend {
    gap: 4px 12px;
    margin: 8px 0 16px;
    font-size: 0.85rem;
  }

  .legend i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 4px;
    border-radius: 50%;
  }

  .source {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    border-radius: 8px;
    background: #1d5fd1;
    color: #fff;
    font-weight: 600;
    text-decoration: none;
  }
</style>
