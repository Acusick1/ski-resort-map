<script lang="ts">
  import { onMount, tick, untrack } from 'svelte'
  import { MediaQuery } from 'svelte/reactivity'
  import AltitudeSlider from './lib/AltitudeSlider.svelte'
  import AprilKey from './lib/AprilKey.svelte'
  import MapView from './lib/MapView.svelte'
  import type { Camera } from './lib/mapHash'
  import FiltersSection from './lib/FiltersSection.svelte'
  import MatchCount from './lib/MatchCount.svelte'
  import OpeningScreen from './lib/OpeningScreen.svelte'
  import Tabs from './lib/Tabs.svelte'
  import ResultsList from './lib/ResultsList.svelte'
  import SearchBox from './lib/SearchBox.svelte'
  import SheetHeader from './lib/SheetHeader.svelte'
  import { createSearch } from './lib/search'
  import { DATA_URL } from './lib/data'
  import { ALTITUDES, countryOptions, emptyFilters, matchingAreas, type Altitude } from './lib/filters'
  import { DEFAULT_SORT, type Obscured, type ResultsStatus, type Scope } from './lib/results'
  import { CUSTOM, rankingOf, startTab, type Tab, type TabId } from './lib/tabs'
  import { loadOutlines, outlineBounds, type OutlineCollection } from './lib/outlines'
  import { snapHeights, type Snap } from './lib/sheet'
  import {
    closeArea,
    dropArea,
    enterTab,
    isAreaEntry,
    isTabEntry,
    openArea,
    readArea,
    readQuery,
    replaceQuery,
    underlayHome,
    writeQuery,
  } from './lib/url'
  import type { AreaCollection } from './lib/types'

  underlayHome()
  const initial = readQuery()

  let areas = $state<AreaCollection | null>(null)
  let error = $state<string | null>(null)
  // Null on the opening screen.
  let tab = $state<Tab | null>(initial.tab)
  // The tab whose box is pointed at on the opening screen.
  let preview = $state<TabId | null>(null)
  let filters = $state(initial.filters)
  let sort = $state(initial.sort)
  let selectedId = $state<string | null>(null)
  let hoverId = $state<string | null>(null)
  let scope = $state<Scope | null>(null)
  let panelRight = $state(0)
  let mapView: MapView
  let main: HTMLElement
  let mainHeight = $state(window.innerHeight)
  let panel: HTMLElement
  let results = $state<ResultsList>()
  let content = $state<HTMLElement>()
  let outlines = $state.raw<OutlineCollection | null>(null)
  // To restore on close: the map view from before zooming to the area, and the control focused
  // before it opened.
  let returnView: Camera | null = null
  let opener: Element | null = null

  // On a narrow screen the panel is a bottom sheet. Matches the media query in the styles.
  const phone = new MediaQuery('max-width: 640px')
  let snap = $state<Snap>('half')
  // What to do once the sheet reaches the height it is moving to.
  let onRest: (() => void) | null = null
  // Whether the user has the filters open. Below full, the phone sheet has room for only their heading.
  let filtersOpen = $state(!phone.current)
  const filtersShown = $derived(filtersOpen && (!phone.current || snap === 'full'))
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

  // What the list ranks by, and what the map shows: the tab, or the box pointed at.
  const ranking = $derived(rankingOf(tab))
  const shown = $derived(rankingOf(tab ?? (preview === null ? null : startTab(preview))))
  // On Height the map's key sets the tab's altitude; on Custom, the filters'.
  const altitude = $derived(shown?.altitude ?? filters.altitude)
  const showKey = $derived(tab?.id === CUSTOM.id || (tab !== null && !!ranking?.key))

  const matches = $derived(
    shown
      ? (areas?.features ?? []).filter((f) => shown.qualifies(f.properties))
      : matchingAreas(areas?.features ?? [], filters),
  )
  const matchIds = $derived(new Set(matches.map((f) => f.properties.id)))
  // Every area in view, matching or not, so filters still apply while the scope is held.
  const liveIds = $derived(
    scope && areas ? new Set(scope(areas.features).map((f) => f.properties.id)) : null,
  )
  // While the phone sheet is full, the scope it went full with.
  let heldIds = $state.raw<Set<string> | null>(null)
  const inViewIds = $derived(heldIds ?? liveIds)
  const inView = $derived(matches.filter((f) => inViewIds?.has(f.properties.id)))

  const status = $derived<ResultsStatus>(areas && scope ? 'ready' : error ? 'failed' : 'loading')

  const countryCodes = $derived(countryOptions(areas?.features ?? []))
  const search = $derived(createSearch(areas?.features ?? []))

  const moveSheet = (to: Snap): void => {
    onRest = null
    if (!phone.current) return
    if (to !== 'full') restingSnap = to
    snap = to
  }

  // From the header. A box left focused would keep the keyboard over the sheet, and tapping it
  // again wouldn't expand the sheet.
  const onHeaderSnap = (to: Snap): void => {
    const focused = document.activeElement
    if (to !== 'full' && focused instanceof HTMLInputElement) focused.blur()
    moveSheet(to)
  }

  // Tabbing into the list at peek raises the sheet, so the focused control is visible.
  const raiseForFocus = (target: Element): void => {
    if (snap !== 'peek' || !target.matches(':focus-visible')) return
    moveSheet('half')
    // The browser scrolled it into the shorter list.
    onRest = () => target.scrollIntoView({ block: 'nearest' })
  }

  // An area opening as the sheet lowers may not reach the top of a short list until it is down.
  const lowerForOpen = (): void => {
    const lowers = phone.current && snap !== 'half'
    moveSheet('half')
    if (lowers) onRest = () => results?.scrollToOpen()
  }

  const onSheetRest = (): void => {
    // The end of an earlier move can come after the next has started.
    if (Math.abs(panel.offsetHeight - sheetHeight) > 1) return
    onRest?.()
    onRest = null
  }

  // loadOutlines fetches once; this hands the result to the map once.
  const requestOutlines = async (): Promise<OutlineCollection | null> => {
    const loaded = await loadOutlines()
    if (outlines === null && loaded !== null) outlines = loaded
    return loaded
  }

  const OUTLINES_WAIT_MS = 2000
  let outlinesWait: Promise<null> | undefined
  // Whether the user has moved the map since the last zoom to an area.
  let userMoved = false

  // The outlines, or null if they are taking too long to keep a zoom waiting. All zooms share one wait.
  const outlinesSoon = (): Promise<OutlineCollection | null> => {
    outlinesWait ??= new Promise((resolve) => setTimeout(() => resolve(null), OUTLINES_WAIT_MS))
    return Promise.race([requestOutlines(), outlinesWait])
  }

  // Frames the area, and again if its outline comes too late for the first time.
  const frameSoon = (id: string, loaded: OutlineCollection | null, animate: boolean): void => {
    userMoved = false
    frame(id, loaded, animate)
    if (loaded) return
    void requestOutlines().then((late) => {
      if (late && !userMoved) frame(id, late, true)
    })
  }

  const onHover = (id: string | null): void => {
    hoverId = id
  }

  // Fits the area's outline beside the panel, or centres its point when there is no outline.
  const frame = (id: string, loaded: OutlineCollection | null, animate: boolean): void => {
    const point = feature(id)
    if (selectedId !== id || !point) return
    const outline = loaded?.features.find((f) => f.properties.id === id)
    mapView.frame(
      outline ? outlineBounds(outline.geometry) : null,
      point.geometry.coordinates as [number, number],
      animate,
    )
  }

  // In the list, which takes the focus, and up close on the map.
  const show = (id: string): void => {
    if (id === selectedId) results?.showOpen()
    selectedId = id
    void zoomToOpen()
  }

  // Opening from a row, the map or a search result. The first open remembers the focus to return to.
  const open = (id: string): void => {
    if (selectedId === null) opener = document.activeElement
    // The opening screen has no list to open it in.
    if (tab === null) {
      tab = startTab(CUSTOM.id)
      preview = null
      enterTab({ tab, filters, sort })
    }
    openArea(id)
    show(id)
  }

  const onArea = (id: string | null): void => {
    if (id === null) {
      if (selected) close()
    } else if (id === selectedId) show(id)
    else {
      if (snap === 'peek') moveSheet('half')
      open(id)
    }
  }

  const onResult = (id: string): void => {
    lowerForOpen()
    open(id)
  }

  const zoomToOpen = async (): Promise<void> => {
    const id = selectedId
    // The view to return to is the one the flight leaves, which starts after this wait.
    const loaded = await outlinesSoon()
    if (id === null || selectedId !== id) return
    returnView ??= mapView.getView()
    if (snap === 'full') moveSheet('half')
    heldIds = null
    frameSoon(id, loaded, true)
  }

  // Closing then leaves the map where the user put it.
  const onUserMove = (): void => {
    userMoved = true
    returnView = null
  }

  const finishClose = async (restoreView: boolean): Promise<void> => {
    const closed = selectedId
    selectedId = null
    onRest = null
    if (restoreView && returnView) mapView.setView(returnView)
    returnView = null
    heldIds = null
    // Back lands on the entry from before the open, which may predate filter changes made since.
    writeQuery({ tab, filters, sort })
    const target = opener
    opener = null
    await tick()
    // Only when the focus went with the detail.
    if (document.activeElement !== document.body) return
    if (closed !== null && results?.focusRow(closed)) return
    // Refocusing the search box on a phone would expand the sheet and raise the keyboard.
    if (phone.current && target instanceof HTMLInputElement) sheetHeader?.focusGrabber()
    else if (target instanceof HTMLElement && target.isConnected) target.focus()
  }

  // Until the Back that closes an area arrives, closing again would go back a second time.
  let goingBack = false

  // Back, Escape, ×, the open row and the map all close; an area this page opened closes through
  // history.
  const close = (): void => {
    if (goingBack) return
    if (closeArea() === 'back') goingBack = true
    else void finishClose(true)
  }

  const onPopState = (): void => {
    goingBack = false
    if (afterBack) {
      const then = afterBack
      afterBack = null
      mapView.keepView()
      then()
      return
    }
    const query = readQuery()
    // By id: the entry under an open area can predate a change to the setting, as to the filters.
    if (query.tab?.id !== tab?.id) {
      // Back or Forward to another tab, or to the opening screen, starts it as its entry has it.
      mapView.keepView()
      startAfresh(query.tab)
      filters = query.filters
      sort = query.sort
      if (readArea() === null || !areas) return
    }
    // Before the data loads, the load step reads the area from the URL itself.
    if (!areas) return
    const id = readArea()
    if (id === selectedId) return
    applyArea(id)
    // Opening and closing decide the map's view, not the history entry.
    mapView.keepView()
  }

  const applyArea = (id: string | null): void => {
    if (id !== null && feature(id)) {
      // Forward to an open area. Its entry may predate filter changes made since.
      writeQuery({ tab, filters, sort })
      show(id)
      return
    }
    if (id === null) {
      void finishClose(true)
      return
    }
    // A stale id is dropped silently, as on load. The entry isn't one this card opened, so its view stays.
    dropArea()
    if (selectedId !== null) void finishClose(false)
    else writeQuery({ tab, filters, sort })
  }

  // What to do once a Back this page made arrives.
  let afterBack: (() => void) | null = null

  // Goes back over the entries `pushed` holds for, then runs `then`.
  const unwind = (pushed: () => boolean, then: () => void): void => {
    if (!pushed()) return then()
    afterBack = () => unwind(pushed, then)
    history.back()
  }

  // Each tab starts afresh, so a setting made elsewhere doesn't hide areas: with no filters, the
  // usual sort, no open area and the map where it starts.
  const startAfresh = (next: Tab | null): void => {
    tab = next
    preview = null
    hoverId = null
    filters = emptyFilters()
    sort = DEFAULT_SORT
    selectedId = null
    onRest = null
    returnView = opener = null
    heldIds = null
    mapView.resetView()
  }

  // Focuses what replaced the control that had the focus.
  const refocus = async (selector: string): Promise<void> => {
    await tick()
    if (document.activeElement === document.body) panel.querySelector<HTMLElement>(selector)?.focus()
  }

  // From the opening screen, the map stays where it is.
  const choose = (id: TabId): void => {
    if (tab === null) {
      tab = startTab(id)
      preview = null
      enterTab({ tab, filters, sort })
      void refocus('[role="tab"][aria-selected="true"]')
      return
    }
    if (id === tab.id) return
    const next = startTab(id)
    unwind(isAreaEntry, () => {
      startAfresh(next)
      replaceQuery({ tab: next, filters, sort })
    })
  }

  const goHome = (): void =>
    unwind(isTabEntry, () => {
      startAfresh(null)
      replaceQuery({ tab: null, filters, sort })
      void refocus('.opening button')
    })

  const setSetting = (setting: string): void => {
    if (tab) tab = { ...tab, setting }
  }

  // The map's key, which on Height sets the tab's altitude.
  const keyAltitude = {
    get: (): Altitude => altitude,
    set: (a: Altitude): void => {
      if (tab?.id === CUSTOM.id) filters.altitude = a
      else if (ALTITUDES.includes(a)) setSetting(String(a))
    },
  }

  // For the keyboard, which can't reach the map's areas. Without modifiers, so it leaves Undo alone.
  const isZoomKey = (e: KeyboardEvent): boolean =>
    e.key.toLowerCase() === 'z' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey

  const toggleFilters = (): void => {
    filtersOpen = !filtersShown
    moveSheet(filtersOpen ? 'full' : 'half')
  }

  const measurePanel = (): void => {
    panelRight = Math.round(panel.getBoundingClientRect().right - main.getBoundingClientRect().left)
  }

  // Before the filters expand or collapse, which on a phone moves the list below them.
  $effect.pre(() => {
    const expanding = filtersShown
    untrack(() => results?.holdPlace(expanding))
  })

  $effect(() => writeQuery({ tab, filters, sort }))

  // Holds the scope when the sheet goes full; otherwise the list follows the map. While the data loads
  // or the map is still moving, it waits for the view that results: a move's end updates `scope`,
  // which re-runs this.
  $effect(() => {
    if (!phone.current || snap !== 'full') heldIds = null
    else if (liveIds && !mapView.isMoving()) heldIds ??= liveIds
  })

  // Changing layout starts the filters as that layout does, with the list following the map. Leaving
  // the phone layout also resets the sheet for the next time it shows.
  $effect(() => {
    filtersOpen = !phone.current
    heldIds = null
    returnView = null
    if (phone.current) return
    snap = restingSnap = 'half'
    dragHeight = null
  })

  onMount(() => {
    void requestOutlines()
    measurePanel()
    const observer = new ResizeObserver(measurePanel)
    observer.observe(main)
    observer.observe(panel)

    void (async () => {
      try {
        const response = await fetch(DATA_URL)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const data = (await response.json()) as AreaCollection | null
        if (!Array.isArray(data?.features)) throw new Error('not a set of areas')
        areas = data
        filters.countries = filters.countries.filter((c) => countryCodes.includes(c))
        // A deep link frames its area over the link's map view; a stale id closes silently, as the area would.
        const linked = readArea()
        if (linked !== null) {
          if (!feature(linked)) close()
          else {
            selectedId = linked
            lowerForOpen()
            frameSoon(linked, await outlinesSoon(), false)
          }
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
    if (e.key === 'Escape' && selected) close()
    else if (isZoomKey(e) && results?.openHasFocus()) void zoomToOpen()
  }}
  onpopstate={onPopState}
/>

<main
  bind:this={main}
  bind:clientHeight={mainHeight}
  class={{ full: snap === 'full', dragging: dragHeight !== null }}
  style:--sheet-height="{sheetHeight}px"
  style:--panel-right="{panelRight}px"
>
  <MapView
    bind:this={mapView}
    {areas}
    {outlines}
    {matchIds}
    {selectedId}
    {hoverId}
    {altitude}
    april={shown?.april ?? null}
    chosen={shown?.chosen ?? null}
    {obscured}
    onselect={onArea}
    onhover={onHover}
    onview={(s) => (scope = s)}
    onusermove={onUserMove}
  />
  {#if ranking?.april}
    <AprilKey level={ranking.april} />
  {:else if showKey}
    <AltitudeSlider bind:altitude={keyAltitude.get, keyAltitude.set} />
  {/if}

  <section
    class="panel"
    bind:this={panel}
    aria-label="Ski areas"
    ontransitionend={(e) => {
      if (e.target === panel) onSheetRest()
    }}
  >
    {#if phone.current}
      <SheetHeader bind:this={sheetHeader} {snap} {heights} bind:dragHeight onsnap={onHeaderSnap}>
        <MatchCount {status} inView={inView.length} matching={matches.length} />
      </SheetHeader>
    {/if}

    <!-- On a phone this scrolls as one, so the search and filters are above an open area. -->
    <div class="content" bind:this={content}>
      <SearchBox
        {search}
        onselect={(result) => onResult(result.areaId)}
        onengage={() => moveSheet('full')}
        showResults={!phone.current || snap === 'full'}
      />
      {#if tab === null}
        <OpeningScreen features={areas?.features ?? []} onchoose={choose} onpreview={(id) => (preview = id)} />
      {:else}
        <Tabs {tab} onchoose={choose} onhome={goHome} onsetting={setSetting}>
          <FiltersSection
            bind:filters
            features={areas?.features ?? []}
            {countryCodes}
            open={filtersShown}
            ontoggle={toggleFilters}
          />
        </Tabs>

        <div
          class="list"
          onfocusin={(e) => raiseForFocus(e.target as Element)}
        >
          <ResultsList
            bind:this={results}
            {status}
            {inView}
            {matches}
            showCount={!phone.current}
            outerScroller={phone.current ? content : undefined}
            {altitude}
            {ranking}
            bind:sort
            {hoverId}
            open={selected}
            onhover={onHover}
            onselect={(id) => (id === selectedId ? close() : open(id))}
            onclose={close}
          />
        </div>
      {/if}
    </div>
  </section>

  {#if error}
    <div class="error" role="alert">Could not load ski area data ({error}).</div>
  {/if}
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
    background: var(--surface);
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  .content {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  /* Keeps 200px while the filters, which shrink a thousand times faster, still have height to give;
    the extra pixel covers the sliver it gives up meanwhile. */
  .list {
    display: flex;
    flex: 1 1 201px;
    flex-direction: column;
    min-height: 0;
  }

  .error {
    position: absolute;
    top: 16px;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.25);
    background: var(--error);
    color: var(--error-text);
  }

  /* The map credits wrap to stay beside the panel. */
  main :global(.maplibregl-ctrl-bottom-right) {
    max-width: calc(100% - var(--panel-right) - 10px);
  }

  /* The bottom sheet, with the map credits just above it. */
  @media (max-width: 640px) {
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

    .content {
      display: block;
      overflow-y: auto;
      /* ResultsList keeps the open area in place. */
      overflow-anchor: none;
    }

    .error {
      z-index: 1;
    }

    main :global(.maplibregl-ctrl-bottom-right) {
      bottom: var(--sheet-height);
      max-width: none;
      transition: bottom 0.2s ease;
    }

    /* Small enough to stay on screen above a full sheet. */
    main :global(.maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib) {
      box-sizing: border-box;
      margin: 0 4px 4px;
      font-size: 10px;
      line-height: 14px;
    }

    .full :global(.maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib) {
      max-height: calc(100vh - var(--sheet-height) - 8px);
      overflow-y: auto;
    }

    /* Fits the strip above a full sheet, over the credits. A long message scrolls. */
    .full .error {
      top: 4px;
      z-index: 2;
      box-sizing: border-box;
      width: max-content;
      max-width: calc(100% - 8px);
      max-height: calc(100% - var(--sheet-height) - 8px);
      overflow-y: auto;
      padding: 6px 12px;
      font-size: 0.85rem;
    }

    .full :global(.maplibregl-ctrl-top-right),
    .full :global(.land-key) {
      visibility: hidden;
    }

    .dragging .panel,
    .dragging :global(.maplibregl-ctrl-bottom-right) {
      transition: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .panel,
    main :global(.maplibregl-ctrl-bottom-right) {
      /* Not none, so transitionend still fires. */
      transition-duration: 1ms;
    }
  }
</style>
