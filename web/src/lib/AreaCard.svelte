<script lang="ts">
  import { UNNAMED, type AreaProperties } from './types'

  let { area, onclose }: { area: AreaProperties; onclose: () => void } = $props()

  const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

  const countries = $derived(
    area.countries.map((code) => regionNames.of(code) ?? code).join(', '),
  )

  const DIFFICULTIES = [
    { key: 'green', label: 'Green', colour: '#2e9e4f' },
    { key: 'blue', label: 'Blue', colour: '#2f7de1' },
    { key: 'red', label: 'Red', colour: '#d6372b' },
    { key: 'black', label: 'Black', colour: '#1b2430' },
  ] as const

  const difficultyTotal = $derived(
    DIFFICULTIES.reduce((sum, d) => sum + area.piste_km_by_difficulty[d.key], 0),
  )

  const km = (value: number): string => `${value.toLocaleString('en', { maximumFractionDigits: 1 })} km`

  const goodFor = $derived(
    area.good_for.map((l) => l.charAt(0).toUpperCase() + l.slice(1)).join(', '),
  )

  const metres = (value: number | null): string =>
    value === null ? 'Unknown' : `${value.toLocaleString('en')} m`
</script>

<aside class="card" aria-label="Area details">
  <header>
    <div>
      <h2>{area.name ?? UNNAMED}</h2>
      <p class="countries">{countries}</p>
    </div>
    <button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
  </header>
  <dl>
    <dt>Summit</dt>
    <dd>{metres(area.summit_elevation_m)}</dd>
    <dt>Base</dt>
    <dd>{metres(area.base_elevation_m)}</dd>
    <dt>Vertical</dt>
    <dd>{metres(area.vertical_m)}</dd>
    <dt>Pistes</dt>
    <dd>{area.piste_km.toLocaleString('en', { maximumFractionDigits: 1 })} km</dd>
    <dt>Lifts</dt>
    <dd>{area.lift_count}</dd>
    {#if area.freeride_km > 0}
      <dt>Freeride / ski routes</dt>
      <dd>{km(area.freeride_km)}</dd>
    {/if}
    {#if goodFor}
      <dt>Good for</dt>
      <dd>{goodFor}</dd>
    {/if}
  </dl>
  {#if difficultyTotal > 0}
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
  <a class="source" href={area.openskimap_url} target="_blank" rel="noopener">
    View on OpenSkiMap
  </a>
</aside>

<style>
  .card {
    position: absolute;
    top: 16px;
    left: 348px;
    z-index: 3;
    box-sizing: border-box;
    width: 360px;
    max-height: calc(100% - 32px);
    overflow-y: auto;
    padding: 16px;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  header {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
  }

  .countries {
    margin: 4px 0 0;
    color: #5b6675;
  }

  .close {
    flex: none;
    width: 44px;
    height: 44px;
    margin: -8px -8px 0 0;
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

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 16px;
    margin: 16px 0;
  }

  dt {
    color: #5b6675;
  }

  dd {
    margin: 0;
    font-weight: 600;
    text-align: right;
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
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin: 8px 0 16px;
    padding: 0;
    list-style: none;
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

  @media (max-width: 640px) {
    .card {
      top: auto;
      right: 0;
      bottom: 0;
      left: 0;
      width: 100%;
      max-height: 50vh;
      border-radius: 12px 12px 0 0;
    }
  }
</style>
