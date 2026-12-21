<script lang="ts">
  import { onMount, tick } from 'svelte'
  import AreaDetail from './lib/AreaDetail.svelte'
  import MapView, { type View } from './lib/MapView.svelte'
  import AppliedFilters from './lib/AppliedFilters.svelte'
  import FilterGroups from './lib/FilterGroups.svelte'
  import QuickFilters from './lib/QuickFilters.svelte'
  import ResultsList from './lib/ResultsList.svelte'
  import SearchBox from './lib/SearchBox.svelte'
  import { createSearch } from './lib/search'
  import { DATA_URL } from './lib/data'
  import { countryOptions, emptyFilters, matchingAreas } from './lib/filters'
  import { count } from './lib/format'
  import { labelTier, type Obscured, type Scope } from './lib/results'
  import { loadOutlines, outlineBounds, type OutlineCollection } from './lib/outlines'
  import { closeArea, dropArea, openArea, readArea, readQuery, writeQuery } from './lib/url'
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
  let detail = $state<AreaDetail>()
  let outlines = $state.raw<OutlineCollection | null>(null)
  // The map view and the focused control from before the card opened, to restore on close.
  let returnView: View | null = null
  let opener: Element | null = null

  const feature = (id: string | null) =>
    id === null ? undefined : areas?.features.find((f) => f.properties.id === id)
  const selected = $derived(feature(selectedId)?.properties ?? null)

  const matches = $derived(matchingAreas(areas?.features ?? [], filters))
  const matchIds = $derived(new Set(matches.map((f) => f.properties.id)))
  const inView = $derived(scope ? scope(matches) : [])
  // An open area keeps its pin and label even when it stops matching.
  const labelIds = $derived(labelTier(inView, sort, selectedId, filters.altitude))

  const countryCodes = $derived(countryOptions(areas?.features ?? []))
  const search = $derived(createSearch(areas?.features ?? []))

  // loadOutlines fetches once; this hands the result to the map once, so it isn't re-sent per hover.
  const requestOutlines = async (): Promise<OutlineCollection | null> => {
    const loaded = await loadOutlines()
    if (outlines === null && loaded !== null) outlines = loaded
    return loaded
  }

  const onHover = (id: string | null): void => {
    hoverId = id
    if (id !== null) void requestOutlines()
  }

  // Fits the area's outline beside the panel, or centres its point when there is no outline.
  const frame = async (id: string, animate: boolean): Promise<void> => {
    const loaded = await requestOutlines()
    const point = feature(id)
    if (selectedId !== id || !point) return
    const outline = loaded?.features.find((f) => f.properties.id === id)
    mapView.frame(
      outline ? outlineBounds(outline.geometry) : null,
      point.geometry.coordinates as [number, number],
      animate,
    )
  }

  const show = async (id: string, animate: boolean): Promise<void> => {
    selectedId = id
    allFiltersOpen = false
    void frame(id, animate)
    await tick()
    detail?.focusHeading()
  }

  // Opening from a row, pin or search result. The first open remembers where to return to.
  const open = (id: string): void => {
    if (selectedId === null) {
      returnView = mapView.getView()
      opener = document.activeElement
    }
    openArea(id)
    void show(id, true)
  }

  const finishClose = async (restoreView: boolean): Promise<void> => {
    selectedId = null
    if (restoreView && returnView) mapView.setView(returnView)
    returnView = null
    // Back lands on the entry from before the open, which may predate filter changes made since.
    writeQuery({ filters, sort })
    const target = opener
    opener = null
    await tick()
    if (target instanceof HTMLElement && target.isConnected) target.focus()
  }

  // Back, × and ← Back to results all close; a card this page opened closes through history.
  const close = (): void => {
    if (closeArea() === 'replaced') void finishClose(false)
  }

  const onPopState = (): void => {
    // Before the data loads, the load step reads the area from the URL itself.
    if (!areas) return
    const id = readArea()
    if (id === selectedId) return
    if (id !== null && feature(id)) {
      // Forward to an open area. Its entry may predate filter changes made since.
      if (selectedId === null) returnView = mapView.getView()
      writeQuery({ filters, sort })
      void show(id, true)
      return
    }
    if (id === null) {
      void finishClose(true)
      return
    }
    // A stale id is dropped silently, as on load. The entry isn't one this card opened, so its view stays.
    dropArea()
    if (selectedId !== null) void finishClose(false)
    else writeQuery({ filters, sort })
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
        // A deep link frames its area over the link's map view; a stale id is dropped silently.
        const linked = readArea()
        if (linked !== null) {
          if (feature(linked)) void show(linked, false)
          else dropArea()
        }
      } catch (e) {
        error = e instanceof Error ? e.message : String(e)
      }
    })()

    return () => observer.disconnect()
  })
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key !== 'Escape') return
    if (allFiltersOpen) void closeAllFilters()
    // A quick-filter popover closes first.
    else if (selected && !panel.querySelector('[role="dialog"]')) close()
  }}
  onpopstate={onPopState}
/>

<main bind:this={main}>
  <MapView
    bind:this={mapView}
    {areas}
    {outlines}
    {matchIds}
    {labelIds}
    {selectedId}
    {hoverId}
    {obscured}
    onselect={(id) => {
      if (id !== null) open(id)
      else if (selected) close()
    }}
    onhover={onHover}
    onview={(s) => (scope = s)}
  />

  <section class="panel" bind:this={panel} aria-label="Ski areas">
    <SearchBox {search} onselect={(result) => open(result.areaId)} />

    <QuickFilters
      bind:filters
      bind:allFiltersButton
      features={areas?.features ?? []}
      {countryCodes}
      inView={inView.length}
      matching={matches.length}
      {allFiltersOpen}
      onallfilters={openAllFilters}
    />
    <AppliedFilters bind:filters />

    <!-- The card covers the list, which stays mounted so it keeps its scroll position. -->
    <div class="body">
      <div class="list" inert={selected !== null}>
        <ResultsList
          {inView}
          matching={matches.length}
          altitude={filters.altitude}
          bind:sort
          {hoverId}
          onhover={onHover}
          onselect={open}
        />
      </div>
      {#if selected}
        <AreaDetail bind:this={detail} area={selected} altitude={filters.altitude} onclose={close} />
      {/if}
    </div>

    {#if allFiltersOpen}
      <div id="all-filters" class="all-filters" role="dialog" aria-labelledby="all-filters-heading">
        <header>
          <h2 id="all-filters-heading" tabindex="-1" bind:this={allFiltersHeading}>All filters</h2>
          <button type="button" class="close" aria-label="Close filters" onclick={closeAllFilters}>×</button>
        </header>
        <div class="scroll">
          <FilterGroups bind:filters features={areas?.features ?? []} {countryCodes} />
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

  .body {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .list {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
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
