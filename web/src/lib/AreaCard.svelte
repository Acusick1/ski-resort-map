<script lang="ts">
  import type { AreaProperties } from './types'

  let { area, onclose }: { area: AreaProperties; onclose: () => void } = $props()

  const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

  const countries = $derived(
    area.countries.map((code) => regionNames.of(code) ?? code).join(', '),
  )

  const metres = (value: number | null): string =>
    value === null ? 'Unknown' : `${value.toLocaleString('en')} m`
</script>

<aside class="card" aria-label="Area details">
  <header>
    <div>
      <h2>{area.name ?? 'Unnamed ski area'}</h2>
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
  </dl>
  <a class="source" href={area.openskimap_url} target="_blank" rel="noopener">
    View on OpenSkiMap
  </a>
</aside>

<style>
  .card {
    position: absolute;
    top: 16px;
    left: 16px;
    z-index: 2;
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
