<script lang="ts">
  // An area's detail, under its row in the results list, or above the list when it has no row.
  import DifficultyBar from './DifficultyBar.svelte'
  import { kmAbove } from './filters'
  import { aprilSnowLabel, count, countryNames, DIFFICULTIES, km, verticalLabel } from './format'
  import { altitudeProfile } from './profile'
  import { UNNAMED, type AreaProperties } from './types'

  let {
    area,
    altitude,
    place,
    onclose,
  }: {
    area: AreaProperties
    altitude: number
    place: 'row' | 'above'
    onclose: () => void
  } = $props()

  // The row names the area itself, so there the detail has no heading.
  let heading = $state<HTMLHeadingElement>()
  let root: HTMLElement

  export function focusHeading(): void {
    // The list decides where to scroll.
    heading?.focus({ preventScroll: true })
  }

  export function element(): HTMLElement {
    return root
  }

  const aprilSnow = $derived(aprilSnowLabel(area.april_snow_km, area.piste_km))

  const metres = (value: number | null): string => (value === null ? 'Unknown' : `${count(value)} m`)

  const above = $derived(kmAbove(area, altitude))
  const profile = $derived(altitudeProfile(area.piste_km_by_band, altitude))
  const peak = $derived(Math.max(...profile.map((b) => b.km)))

  const difficultyTotal = $derived(
    DIFFICULTIES.reduce((sum, d) => sum + area.piste_km_by_difficulty[d.key], 0),
  )
</script>

<!-- Focusable, so a click on its text leaves the focus here and Z still zooms. -->
<aside class={['detail', place]} aria-label="Area details" tabindex="-1" bind:this={root}>
  {#if place === 'above'}
    <div class="top">
      <h2 tabindex="-1" aria-keyshortcuts="Z" bind:this={heading}>{area.name ?? UNNAMED}</h2>
      <button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
    </div>
    <p class="countries">{countryNames(area.countries)} · {km(area.piste_km)} · {verticalLabel(area.vertical_m)}</p>
    <DifficultyBar {area} />
  {/if}

  <!-- The bar is above, in the row or under the name. -->
  {#if difficultyTotal > 0}
    <h3>Difficulty</h3>
    <ul class="legend" aria-label="Piste km by difficulty">
      {#each DIFFICULTIES as d (d.key)}
        <li><i style:background={d.colour}></i>{d.label} <b>{km(area.piste_km_by_difficulty[d.key])}</b></li>
      {/each}
    </ul>
  {/if}

  <h3>Snow and lifts</h3>
  <dl class="stats">
    <div>
      <dt>Snow reliability (estimate)</dt>
      <dd>{area.snow ? `${area.snow.value} / 5` : 'Unknown'}</dd>
      {#if aprilSnow}<dd class="april">{aprilSnow}</dd>{/if}
      {#if area.glacier}<dd class="glacier">Glacier terrain</dd>{/if}
    </div>
    <div>
      <dt>Lifts</dt>
      <dd>{count(area.lift_count)}</dd>
    </div>
    {#if area.freeride_km > 0}
      <div>
        <dt>Freeride</dt>
        <dd>{km(area.freeride_km)}</dd>
      </div>
    {/if}
  </dl>

  <h3>Altitude</h3>
  {#if profile.length > 0}
    <p class="lead">
      {#if above > 0}<b>{km(above)}</b> of pistes above {count(altitude)} m{:else}No pistes above {count(altitude)} m{/if}
    </p>
    <figure class="profile" aria-label="Piste km by altitude">
      <p class="end">Summit {metres(area.summit_elevation_m)}</p>
      <ol>
        {#each profile as band (band.floor)}
          <li class={{ high: band.above }}>
            <span class="alt">{count(band.floor)} m</span>
            <span class="track"><span class="fill" style:width="{peak > 0 ? (band.km / peak) * 100 : 0}%"></span></span>
            <span class="km">{km(band.km)}</span>
          </li>
        {/each}
      </ol>
      <p class="end">Base {metres(area.base_elevation_m)}</p>
    </figure>
  {:else}
    <p class="note">No piste altitude data for this area.</p>
  {/if}

  {#if area.villages.length > 0}
    <h3>Villages</h3>
    <p class="lead">{area.villages.join(', ')}</p>
  {/if}

  <a class="source" href={area.openskimap_url} target="_blank" rel="noopener">See the piste map on OpenSkiMap</a>
</aside>

<style>
  .detail {
    box-sizing: border-box;
    padding: 0 16px 16px;
    background: var(--surface);
    /* Only a click focuses it. */
    outline: none;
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
    border-bottom: 1px solid var(--line);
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
    background: var(--surface);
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
    background: var(--hover);
  }

  h2 {
    margin: 4px 0 0;
    font-size: 1.25rem;
  }

  h3 {
    margin: 16px 0 8px;
    color: var(--text-secondary);
    font-size: 0.8rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .countries {
    margin: 4px 0 8px;
    color: var(--text-secondary);
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin: 0;
  }

  .stats div {
    padding: 8px;
    border-radius: 8px;
    background: var(--raised);
  }

  dt {
    color: var(--text-secondary);
    font-size: 0.75rem;
  }

  dd {
    margin: 2px 0 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  dd.april {
    color: var(--text-secondary);
    font-size: 0.8rem;
    font-weight: 400;
  }

  dd.glacier {
    color: var(--glacier-text);
    font-size: 0.8rem;
  }

  .lead {
    margin: 0 0 8px;
    color: var(--text-soft);
    font-size: 0.85rem;
  }

  .note {
    margin: 0 0 8px;
    color: var(--text-secondary);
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
    color: var(--text-secondary);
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
    background: var(--control-line);
  }

  .high .fill {
    background: var(--accent);
  }

  .high .alt,
  .high .km {
    color: var(--text);
    font-weight: 600;
  }

  .end {
    margin: 0;
    padding-left: 62px;
    color: var(--text-soft);
    font-weight: 600;
  }

  .legend {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;
  }

  .legend b {
    display: block;
    margin-top: 2px;
    font-variant-numeric: tabular-nums;
  }

  .legend i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 4px;
    border-radius: 50%;
    /* For the black one. */
    outline: 1px solid var(--edge);
  }

  .source {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-top: 8px;
    color: var(--accent-text);
    font-size: 0.85rem;
  }

  /* The phone sheet scrolls it along with the list. */
  @media (max-width: 640px) {
    .above {
      max-height: none;
      overflow: visible;
    }
  }
</style>
