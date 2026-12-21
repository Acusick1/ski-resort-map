<script lang="ts">
  import { onMount } from 'svelte'
  import AreaCard from './lib/AreaCard.svelte'
  import MapView from './lib/MapView.svelte'
  import FilterPanel from './lib/FilterPanel.svelte'
  import SearchBox from './lib/SearchBox.svelte'
  import { createSearch, type SearchResult } from './lib/search'
  import { DATA_URL } from './lib/data'
  import { fromSearchParams, rangeExtents, toSearchParams, visibleAreas } from './lib/filters'
  import type { AreaCollection } from './lib/types'

  let areas = $state<AreaCollection | null>(null)
  let error = $state<string | null>(null)
  let filters = $state(fromSearchParams(new URLSearchParams(location.search)))
  let selectedId = $state<string | null>(null)
  let mapView: MapView

  const selected = $derived(
    areas?.features.find((f) => f.properties.id === selectedId)?.properties ?? null,
  )

  const visible = $derived<AreaCollection | null>(
    areas && { ...areas, features: visibleAreas(areas.features, filters) },
  )
  const countryCodes = $derived([...new Set(areas?.features.flatMap((f) => f.properties.countries))])

  const extents = $derived(rangeExtents(areas?.features ?? []))

  const search = $derived(createSearch(areas?.features ?? []))

  const selectResult = (result: SearchResult): void => {
    const feature = areas?.features.find((f) => f.properties.id === result.areaId)
    if (!feature) return
    selectedId = result.areaId
    mapView.flyTo(feature.geometry.coordinates as [number, number])
  }

  $effect(() => {
    const query = toSearchParams(filters).toString()
    history.replaceState(null, '', `${location.pathname}${query && `?${query}`}${location.hash}`)
  })

  onMount(async () => {
    try {
      const response = await fetch(DATA_URL)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      areas = (await response.json()) as AreaCollection
      filters.countries = filters.countries.filter((c) => countryCodes.includes(c))
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
  })
</script>

<main>
  <MapView bind:this={mapView} areas={visible} {selectedId} onselect={(id) => (selectedId = id)} />

  <SearchBox {search} onselect={selectResult} />

  <FilterPanel
    bind:filters
    {countryCodes}
    {extents}
    matched={visible?.features.length ?? 0}
    total={areas?.features.length ?? 0}
  />

  {#if selected}
    <AreaCard area={selected} onclose={() => (selectedId = null)} />
  {/if}

  {#if error}
    <div class="status error" role="alert">Could not load ski area data ({error}).</div>
  {:else if !areas}
    <div class="status" role="status">Loading ski areas…</div>
  {/if}

  <a class="download" href={DATA_URL} download="linked-areas.geojson">
    Download data (GeoJSON, ODbL)
  </a>
</main>

<style>
  main {
    position: relative;
    height: 100%;
    overflow: hidden;
  }

  .status {
    position: absolute;
    top: 16px;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.25);
  }

  .status.error {
    background: #fde8e6;
    color: #8a1c10;
  }

  .download {
    position: absolute;
    right: 10px;
    bottom: 34px;
    z-index: 1;
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 12px;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 1px 6px rgb(0 0 0 / 0.25);
    color: #1d5fd1;
    font-size: 0.85rem;
    text-decoration: none;
  }

  /* Keep the download link and attribution above the collapsed filter sheet. */
  @media (max-width: 640px) {
    .download {
      bottom: 104px;
    }

    main :global(.maplibregl-ctrl-bottom-right) {
      bottom: 44px;
    }
  }
</style>
