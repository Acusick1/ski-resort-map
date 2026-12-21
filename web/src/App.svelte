<script lang="ts">
  import { onMount, tick } from 'svelte'
  import AreaCard from './lib/AreaCard.svelte'
  import MapView from './lib/MapView.svelte'
  import FilterPanel from './lib/FilterPanel.svelte'
  import ResultsList from './lib/ResultsList.svelte'
  import SearchBox from './lib/SearchBox.svelte'
  import { createSearch } from './lib/search'
  import { DATA_URL } from './lib/data'
  import { activeFilterCount, emptyFilters, matchingAreas, rangeExtents } from './lib/filters'
  import { count } from './lib/format'
  import { labelTier, type Obscured, type Scope } from './lib/results'
  import { readQuery, writeQuery } from './lib/url'
  import type { AreaCollection } from './lib/types'

  const initial = readQuery()

  let areas = $state<AreaCollection | null>(null)
  let error = $state<string | null>(null)
  let filters = $state(initial.filters)
  let sort = $state(initial.sort)
  let selectedId = $state<string | null>(null)
  let hoverId = $state<string | null>(null)
  let scope = $state<Scope | null>(null)
  let obscured = $state<Obscured>({ left: 0, bottom: 0 })
  let allFiltersOpen = $state(false)
  let mapView: MapView
  let main: HTMLElement
  let panel: HTMLElement
  let allFiltersButton = $state<HTMLButtonElement>()
  let allFiltersHeading = $state<HTMLHeadingElement>()

  const selected = $derived(
    areas?.features.find((f) => f.properties.id === selectedId)?.properties ?? null,
  )

  const matches = $derived(matchingAreas(areas?.features ?? [], filters))
  const matchIds = $derived(new Set(matches.map((f) => f.properties.id)))
  const inView = $derived(scope ? scope(matches) : [])
  const labelIds = $derived(
    labelTier(inView, sort, selectedId !== null && matchIds.has(selectedId) ? selectedId : null),
  )

  const countryCodes = $derived([...new Set(areas?.features.flatMap((f) => f.properties.countries))])
  const extents = $derived(rangeExtents(areas?.features ?? []))
  const search = $derived(createSearch(areas?.features ?? []))
  const activeFilters = $derived(activeFilterCount(filters))

  // Rows and search results select an area and bring it into view; pins are already in view.
  const select = (id: string | null, fly: boolean): void => {
    selectedId = id
    const feature = id === null ? undefined : areas?.features.find((f) => f.properties.id === id)
    if (fly && feature) mapView.flyTo(feature.geometry.coordinates as [number, number])
  }

  const openAllFilters = async (): Promise<void> => {
    allFiltersOpen = true
    await tick()
    allFiltersHeading?.focus()
  }

  const closeAllFilters = async (): Promise<void> => {
    allFiltersOpen = false
    await tick()
    allFiltersButton?.focus()
  }

  // The map treats whatever the panel covers as outside the view.
  const measurePanel = (): void => {
    const m = main.getBoundingClientRect()
    const p = panel.getBoundingClientRect()
    obscured =
      p.width < m.width / 2
        ? { left: Math.round(p.right - m.left), bottom: 0 }
        : { left: 0, bottom: Math.round(m.bottom - p.top) }
  }

  $effect(() => writeQuery({ filters, sort }))

  onMount(() => {
    measurePanel()
    const observer = new ResizeObserver(measurePanel)
    observer.observe(main)
    observer.observe(panel)

    void (async () => {
      try {
        const response = await fetch(DATA_URL)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        areas = (await response.json()) as AreaCollection
        filters.countries = filters.countries.filter((c) => countryCodes.includes(c))
      } catch (e) {
        error = e instanceof Error ? e.message : String(e)
      }
    })()

    return () => observer.disconnect()
  })
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && allFiltersOpen) void closeAllFilters()
  }}
/>

<main bind:this={main}>
  <MapView
    bind:this={mapView}
    {areas}
    {matchIds}
    {labelIds}
    {selectedId}
    {hoverId}
    {obscured}
    onselect={(id) => select(id, false)}
    onhover={(id) => (hoverId = id)}
    onview={(s) => (scope = s)}
  />

  <section class="panel" bind:this={panel} aria-label="Ski areas">
    <SearchBox {search} onselect={(result) => select(result.areaId, true)} />

    <div class="filter-row" role="toolbar" aria-label="Filters">
      <button
        type="button"
        class={['chip', { active: activeFilters > 0 }]}
        bind:this={allFiltersButton}
        aria-expanded={allFiltersOpen}
        aria-controls="all-filters"
        onclick={openAllFilters}
      >
        All filters
        {#if activeFilters > 0}<span class="badge" aria-label="{activeFilters} active">{activeFilters}</span>{/if}
      </button>
    </div>

    <ResultsList
      {inView}
      matching={matches.length}
      bind:sort
      {hoverId}
      onhover={(id) => (hoverId = id)}
      onselect={(id) => select(id, true)}
    />

    {#if allFiltersOpen}
      <div id="all-filters" class="all-filters" role="dialog" aria-labelledby="all-filters-heading">
        <header>
          <h2 id="all-filters-heading" tabindex="-1" bind:this={allFiltersHeading}>All filters</h2>
          <button type="button" class="close" aria-label="Close filters" onclick={closeAllFilters}>×</button>
        </header>
        <div class="scroll">
          <FilterPanel bind:filters {countryCodes} {extents} />
        </div>
        <footer>
          <button type="button" class="clear" onclick={() => (filters = emptyFilters())}>Clear all</button>
          <button type="button" class="show" onclick={closeAllFilters}>
            Show {count(matches.length)} {matches.length === 1 ? 'area' : 'areas'}
          </button>
        </footer>
      </div>
    {/if}
  </section>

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
    --panel-sheet: 45%;
    position: relative;
    height: 100%;
    overflow: hidden;
  }

  .panel {
    position: absolute;
    top: 10px;
    bottom: 10px;
    left: 10px;
    z-index: 2;
    display: flex;
    flex-direction: column;
    width: 380px;
    overflow: hidden;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  .filter-row {
    display: flex;
    gap: 8px;
    padding: 8px 16px;
  }

  .chip {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 14px;
    border: 1px solid #c5cdd8;
    border-radius: 999px;
    background: #fff;
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }

  .chip.active {
    border-color: #1d5fd1;
    background: #eef3fc;
    color: #17468f;
    font-weight: 600;
  }

  .badge {
    min-width: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: #1d5fd1;
    color: #fff;
    font-size: 0.75rem;
    text-align: center;
  }

  .all-filters {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    background: #fff;
  }

  .all-filters header,
  .all-filters footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 8px 16px;
  }

  .all-filters header {
    border-bottom: 1px solid #e6e9ed;
  }

  .all-filters footer {
    border-top: 1px solid #e6e9ed;
  }

  .all-filters h2 {
    margin: 0;
    font-size: 1.1rem;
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

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .clear {
    min-height: 44px;
    border: 0;
    background: none;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .show {
    flex: 1;
    min-height: 44px;
    border: 0;
    border-radius: 8px;
    background: #1d5fd1;
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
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

  /* A stopgap bottom panel until the mobile layout (#24); the download link and attribution sit above it. */
  @media (max-width: 640px) {
    .panel {
      top: auto;
      right: 0;
      bottom: 0;
      left: 0;
      width: auto;
      height: var(--panel-sheet);
      border-radius: 12px 12px 0 0;
    }

    .download {
      bottom: calc(var(--panel-sheet) + 34px);
    }

    main :global(.maplibregl-ctrl-bottom-right) {
      bottom: var(--panel-sheet);
    }
  }
</style>
