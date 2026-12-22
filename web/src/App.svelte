<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { MediaQuery } from 'svelte/reactivity'
  import AreaDetail from './lib/AreaDetail.svelte'
  import MapView, { type View } from './lib/MapView.svelte'
  import AppliedFilters from './lib/AppliedFilters.svelte'
  import FilterGroups from './lib/FilterGroups.svelte'
  import MatchCount from './lib/MatchCount.svelte'
  import QuickFilters from './lib/QuickFilters.svelte'
  import ResultsList from './lib/ResultsList.svelte'
  import SearchBox from './lib/SearchBox.svelte'
  import SheetHeader from './lib/SheetHeader.svelte'
  import { createSearch } from './lib/search'
  import { DATA_URL } from './lib/data'
  import { countryOptions, emptyFilters, matchingAreas } from './lib/filters'
  import { count } from './lib/format'
  import { labelTier, type Obscured, type Scope } from './lib/results'
  import { loadOutlines, outlineBounds, type OutlineCollection } from './lib/outlines'
  import { snapHeights, type Snap } from './lib/sheet'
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
  let panelRight = $state(0)
  let allFiltersOpen = $state(false)
  let mapView: MapView
  let main: HTMLElement
  let mainHeight = $state(window.innerHeight)
  let panel: HTMLElement
  let list: HTMLElement
  let allFiltersButton = $state<HTMLButtonElement>()
  let allFiltersHeading = $state<HTMLHeadingElement>()
  let detail = $state<AreaDetail>()
  let outlines = $state.raw<OutlineCollection | null>(null)
  // The map view and the focused control from before the card opened, to restore on close.
  let returnView: View | null = null
  let opener: Element | null = null

  // On a narrow screen the panel is a bottom sheet. Matches the media query in the styles.
  const phone = new MediaQuery('max-width: 640px')
  let snap = $state<Snap>('half')
  // Where the sheet rests, or last rested before going full.
  let restingSnap = $state<Exclude<Snap, 'full'>>('half')
  let dragHeight = $state<number | null>(null)
  let sheetHeader = $state<SheetHeader>()
  const heights = $derived(snapHeights(mainHeight))
  const sheetHeight = $derived(dragHeight ?? heights[snap])

  // The map treats whatever the panel covers as outside the view. A full sheet leaves almost no
  // map, so the map keeps the padding it had before; a drag counts once it snaps.
  const obscured = $derived<Obscured>(
    phone.current ? { left: 0, bottom: heights[restingSnap] } : { left: panelRight, bottom: 0 },
  )

  const feature = (id: string | null) =>
    id === null ? undefined : areas?.features.find((f) => f.properties.id === id)
  const selected = $derived(feature(selectedId)?.properties ?? null)

  const matches = $derived(matchingAreas(areas?.features ?? [], filters))
  const matchIds = $derived(new Set(matches.map((f) => f.properties.id)))
  // Every area in view, matching or not, so filters still apply while the scope is held.
  const liveIds = $derived(
    scope && areas ? new Set(scope(areas.features).map((f) => f.properties.id)) : null,
  )
  // While the sheet is full, the scope it went full with.
  let heldIds = $state.raw<Set<string> | null>(null)
  const inViewIds = $derived(heldIds ?? liveIds)
  const inView = $derived(matches.filter((f) => inViewIds?.has(f.properties.id)))
  // An open area keeps its pin and label even when it stops matching.
  const labelIds = $derived(labelTier(inView, sort, selectedId, filters.altitude))

  const countryCodes = $derived(countryOptions(areas?.features ?? []))
  const search = $derived(createSearch(areas?.features ?? []))

  const moveSheet = (to: Snap): void => {
    if (!phone.current) return
    if (to !== 'full') restingSnap = to
    snap = to
  }

  // From the header. A box left focused would keep the keyboard over the sheet, and tapping it
  // again wouldn't expand the sheet.
  const onHeaderSnap = (to: Snap): void => {
    const focused = document.activeElement
    if (to !== 'full' && focused instanceof HTMLInputElement) focused.blur()
    // Peek shows the search box and the quick filters, which All filters would cover.
    if (to === 'peek') allFiltersOpen = false
    moveSheet(to)
  }

  // Tabbing into the list at peek raises the sheet, so the focused control is visible.
  const raiseForFocus = (target: Element): void => {
    if (snap === 'peek' && target.matches(':focus-visible')) moveSheet('half')
  }

  // A row focused while the sheet was rising was scrolled into a shorter list.
  const revealFocus = (): void => {
    if (snap !== 'peek') list.querySelector(':focus')?.scrollIntoView({ block: 'nearest' })
  }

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
    moveSheet('half')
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
    // Closed at full: the list goes with the restored view, not the open area's.
    if (heldIds) heldIds = liveIds
    // Back lands on the entry from before the open, which may predate filter changes made since.
    writeQuery({ filters, sort })
    const target = opener
    opener = null
    await tick()
    // Refocusing the search box on a phone would expand the sheet and raise the keyboard.
    if (phone.current && target instanceof HTMLInputElement) sheetHeader?.focusGrabber()
    else if (target instanceof HTMLElement && target.isConnected) target.focus()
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
    moveSheet('full')
    await tick()
    allFiltersHeading?.focus()
  }

  const closeAllFilters = async (): Promise<void> => {
    allFiltersOpen = false
    moveSheet('half')
    await tick()
    allFiltersButton?.focus()
  }

  const measurePanel = (): void => {
    panelRight = Math.round(panel.getBoundingClientRect().right - main.getBoundingClientRect().left)
  }

  $effect(() => writeQuery({ filters, sort }))

  // Holds the scope when the sheet goes full. While the data loads or the map is still moving, it
  // waits for the view that results: a move's end updates `scope`, which re-runs this.
  $effect(() => {
    if (snap !== 'full') heldIds = null
    else if (liveIds && !mapView.isMoving()) heldIds ??= liveIds
  })

  // Leaving the phone layout resets the sheet for the next time it shows.
  $effect(() => {
    if (phone.current) return
    snap = restingSnap = 'half'
    dragHeight = null
  })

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

<main
  bind:this={main}
  bind:clientHeight={mainHeight}
  class={{ full: snap === 'full', dragging: dragHeight !== null }}
  style:--sheet-height="{sheetHeight}px"
>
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

  <section
    class="panel"
    bind:this={panel}
    aria-label="Ski areas"
    ontransitionend={(e) => {
      if (e.target === panel) revealFocus()
    }}
  >
    {#if phone.current}
      <SheetHeader bind:this={sheetHeader} {snap} {heights} bind:dragHeight onsnap={onHeaderSnap}>
        {#if !selected}<MatchCount inView={inView.length} matching={matches.length} />{/if}
      </SheetHeader>
    {/if}

    <div class="content">
      <!-- On a phone an open area hides these but keeps their space, so the list keeps its scroll. -->
      <div class={['controls', { covered: selected }]}>
        <!-- Placed twice so the tab order follows the layout: the chips come first on a phone. -->
        {#if phone.current}<AppliedFilters bind:filters />{/if}
        <SearchBox
          {search}
          onselect={(result) => open(result.areaId)}
          onengage={() => moveSheet('full')}
          showResults={!phone.current || snap === 'full'}
        />
        <QuickFilters
          bind:filters
          bind:allFiltersButton
          features={areas?.features ?? []}
          {countryCodes}
          inView={inView.length}
          matching={matches.length}
          {allFiltersOpen}
          atPeek={snap === 'peek'}
          onopen={() => {
            if (snap === 'peek') moveSheet('half')
          }}
          onallfilters={openAllFilters}
        />
        {#if !phone.current}<AppliedFilters bind:filters />{/if}
      </div>

      <!-- The card covers the list, which stays mounted so it keeps its scroll position. -->
      <div class="body">
        <div
          class="list"
          bind:this={list}
          inert={selected !== null}
          onfocusin={(e) => raiseForFocus(e.target as Element)}
        >
          <ResultsList
            {inView}
            matching={matches.length}
            showCount={!phone.current}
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
    </div>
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

  .content {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .controls {
    display: contents;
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

  /* The bottom sheet. The download link and the attribution share a row just above it. */
  @media (max-width: 640px) {
    main {
      --download-width: 92px;
    }

    .panel {
      top: auto;
      right: 0;
      bottom: 0;
      left: 0;
      width: auto;
      height: var(--sheet-height);
      /* Unlike hidden, clip can't be scrolled by focusing something below the fold. */
      overflow: clip;
      border-radius: 14px 14px 0 0;
      /* As long as the map's padding takes to ease, in MapView. */
      transition: height 0.2s ease;
    }

    .controls.covered {
      visibility: hidden;
    }

    /* The card then fills .content rather than .body. */
    .body {
      position: static;
    }

    .status {
      z-index: 1;
    }

    .download {
      right: auto;
      bottom: calc(var(--sheet-height) + 4px);
      left: 4px;
      width: var(--download-width);
      box-sizing: border-box;
      padding: 0 6px;
      font-size: 11px;
      transition: bottom 0.2s ease;
    }

    main :global(.maplibregl-ctrl-bottom-right) {
      bottom: var(--sheet-height);
      transition: bottom 0.2s ease;
    }

    /* Small enough to stay clear of the download link, and on screen above a full sheet. */
    main :global(.maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib) {
      max-width: calc(100vw - var(--download-width) - 12px);
      box-sizing: border-box;
      margin: 0 4px 4px 0;
      font-size: 10px;
      line-height: 14px;
    }

    .full :global(.maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib) {
      max-height: calc(100vh - var(--sheet-height) - 8px);
      overflow-y: auto;
    }

    .full :global(.maplibregl-ctrl-top-right) {
      visibility: hidden;
    }

    .dragging .panel,
    .dragging .download,
    .dragging :global(.maplibregl-ctrl-bottom-right) {
      transition: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .panel,
    .download,
    main :global(.maplibregl-ctrl-bottom-right) {
      /* Not none, so transitionend still fires. */
      transition-duration: 1ms;
    }
  }
</style>
