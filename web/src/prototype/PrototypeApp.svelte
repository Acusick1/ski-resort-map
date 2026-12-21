<script lang="ts">
  // PROTOTYPE — throwaway. One layout for picking a resort, reworked to follow established
  // travel-site conventions (docs/research/map-list-search-ux.md):
  //   - filters and results visible together: quick-filter chips over the list, plus "All filters"
  //   - applied-filter chips with Clear all; "N in map view of M matching"
  //   - tiered pins: labels for the top matches in view, dots for the rest, grey for non-matches
  //   - area detail overlays the list (list keeps its scroll), lives in the URL, Back closes it
  //   - mobile: persistent 3-snap bottom sheet; peek shows the count and applied chips
  import { onMount } from 'svelte'
  import type { LngLatBounds } from 'maplibre-gl'
  import { DATA_URL } from '../lib/data'
  import { createSearch, type SearchResult } from '../lib/search'
  import type { AreaCollection } from '../lib/types'
  import ProtoMap from './ProtoMap.svelte'
  import ProtoFilters, { type Group } from './ProtoFilters.svelte'
  import ProtoResults from './ProtoResults.svelte'
  import ProtoChips from './ProtoChips.svelte'
  import ProtoCard from './ProtoCard.svelte'
  import ProtoSearch from './ProtoSearch.svelte'
  import { activeCount, emptyProtoFilters, fmt, matchesProto, sortAreas, toProto, type ProtoArea, type SortKey } from './protoData'

  let areas = $state<ProtoArea[]>([])
  let filters = $state(emptyProtoFilters())
  let sort = $state<SortKey>('piste')
  let bounds = $state<LngLatBounds | null>(null)
  let selectedId = $state<string | null>(null)
  let hoverId = $state<string | null>(null)
  let quick = $state<Group | null>(null)
  let allOpen = $state(false)
  let snap = $state<'peek' | 'half' | 'full'>('half')
  let mobile = $state(false)
  let map: ProtoMap

  const matches = $derived(areas.filter((a) => matchesProto(a, filters)))
  const matchIds = $derived(new Set(matches.map((a) => a.id)))
  const inView = $derived(bounds ? matches.filter((a) => bounds!.contains([a.lng, a.lat])) : matches)
  const labelIds = $derived(
    new Set([...sortAreas(inView, sort, filters.altitude).slice(0, mobile ? 12 : 20).map((a) => a.id), ...(selectedId ? [selectedId] : [])]),
  )
  const selected = $derived(areas.find((a) => a.id === selectedId) ?? null)
  const search = $derived(createSearch(areas.map((a) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [a.lng, a.lat] }, properties: a }))))
  const count = $derived(activeCount(filters))

  const groupActive = (g: Group): boolean =>
    g === 'altitude' ? filters.high !== null
      : g === 'size' ? [...filters.piste, ...filters.vertical].some((x) => x !== null)
        : g === 'level' ? filters.levels.length > 0
          : filters.snow !== null || filters.glacier
  const QUICK: [Group, string][] = [['altitude', 'Altitude'], ['size', 'Size'], ['level', 'Level']]

  // --- Selection lives in the URL; Back closes the card. ---
  const urlArea = (): string | null => new URLSearchParams(location.search).get('area')
  const writeUrl = (id: string | null, push: boolean): void => {
    const params = new URLSearchParams(location.search)
    if (id) params.set('area', id)
    else params.delete('area')
    history[push ? 'pushState' : 'replaceState']({ area: id }, '', `${location.pathname}?${params}${location.hash}`)
  }
  const select = (a: ProtoArea): void => {
    if (selectedId === null) map.saveView()
    writeUrl(a.id, selectedId === null)
    selectedId = a.id
    quick = null
    allOpen = false
    if (mobile && snap !== 'half') snap = 'half'
    queueMicrotask(() => map.focus(a))
  }
  const closeCard = (): void => {
    if (history.state?.area) history.back()
    else {
      writeUrl(null, false)
      selectedId = null
      map.restoreView()
    }
  }
  const pick = (r: SearchResult): void => {
    const a = areas.find((x) => x.id === r.areaId)
    if (a) select(a)
  }

  // --- Mobile sheet ---
  const SHEET = { peek: 172, half: 0.5, full: 0.92 }
  let vh = $state(window.innerHeight)
  let drag = $state<number | null>(null)
  const sheetPx = $derived(drag ?? (snap === 'peek' ? SHEET.peek : vh * SHEET[snap]))
  const padding = $derived(mobile ? { left: 0, right: 0, top: 0, bottom: sheetPx } : { left: 400, right: 0, top: 0, bottom: 0 })
  let startY = 0
  let startH = 0
  const onDown = (e: PointerEvent): void => {
    if ((e.target as HTMLElement).closest('button')) return
    startY = e.clientY
    startH = sheetPx
    drag = sheetPx
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent): void => {
    if (drag !== null) drag = Math.min(vh * SHEET.full, Math.max(SHEET.peek, startH + startY - e.clientY))
  }
  const onUp = (): void => {
    if (drag === null) return
    const h = drag
    const options = [['peek', SHEET.peek], ['half', vh * SHEET.half], ['full', vh * SHEET.full]] as const
    if (Math.abs(h - startH) < 4) snap = snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'peek'
    else snap = options.reduce((best, o) => (Math.abs(o[1] - h) < Math.abs(best[1] - h) ? o : best))[0]
    drag = null
  }

  onMount(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    mobile = mq.matches
    mq.onchange = () => (mobile = mq.matches)
    window.onresize = () => (vh = window.innerHeight)
    window.onpopstate = () => {
      const id = urlArea()
      if (selectedId && !id) map.restoreView()
      selectedId = id
    }
    fetch(DATA_URL).then((r) => r.json()).then((d: AreaCollection) => {
      areas = d.features.map(toProto)
      const id = urlArea()
      const a = id && areas.find((x) => x.id === id)
      if (a) {
        selectedId = a.id
        setTimeout(() => map.focus(a), 600)
      }
    })
  })
</script>

{#snippet panel()}
  <!-- On mobile an open area gets the whole sheet, like a map app's place sheet. -->
  {#if !(mobile && selected)}
  <ProtoSearch {search} onpick={pick} onfocus={() => mobile && (snap = 'full')} />

  <div class="quickbar" role="toolbar" aria-label="Quick filters">
    {#each QUICK as [g, label] (g)}
      <button type="button" class={['qf', { active: groupActive(g), open: quick === g }]} aria-expanded={quick === g}
        onclick={() => { quick = quick === g ? null : g; allOpen = false }}>
        {label} <span aria-hidden="true">▾</span>
      </button>
    {/each}
    <button type="button" class={['qf', 'all', { active: count > 0 }]} onclick={() => { allOpen = true; quick = null; if (mobile) snap = 'full' }}>
      All filters{#if count}<b>{count}</b>{/if}
    </button>
  </div>

  {#if quick}
    <div class="popover" role="dialog" aria-label="{quick} filter">
      <ProtoFilters bind:filters {areas} only={quick} />
      <div class="popfoot">
        <span>{fmt(inView.length)} in view · {fmt(matches.length)} matching</span>
        <button type="button" class="done" onclick={() => (quick = null)}>Done</button>
      </div>
    </div>
  {/if}

  {/if}
  {#if !mobile}<ProtoChips bind:filters />{/if}

  <div class="body">
    <div class="scroll">
      <ProtoResults areas={inView} total={matches.length} altitude={filters.altitude} bind:sort {hoverId} showCount={!mobile}
        onhover={(id) => (hoverId = id)} onselect={select} />
    </div>

    {#if selected}
      <div class="overlay scroll">
        <ProtoCard area={selected} altitude={filters.altitude} onback={closeCard} />
      </div>
    {/if}
  </div>

  {#if allOpen}
    <div class="allfilters" role="dialog" aria-label="All filters">
      <header><h2>Filters</h2><button type="button" class="x" aria-label="Close filters" onclick={() => (allOpen = false)}>×</button></header>
      <div class="scroll"><ProtoFilters bind:filters {areas} /></div>
      <footer>
        <button type="button" class="clearall" onclick={() => (filters = emptyProtoFilters())}>Clear all</button>
        <button type="button" class="show" onclick={() => { allOpen = false; if (mobile) snap = 'half' }}>Show {fmt(matches.length)} areas</button>
      </footer>
    </div>
  {/if}
{/snippet}

<main class:mobile>
  <ProtoMap bind:this={map} {areas} {matchIds} {labelIds} {selectedId} {hoverId} {padding}
    onselect={(id) => { const a = areas.find((x) => x.id === id); if (a) select(a); else if (selectedId) closeCard() }}
    onhover={(id) => (hoverId = id)} onbounds={(b) => (bounds = b)} />

  {#if mobile}
    <section class="sheet panel-host" style:height="{sheetPx}px" class:dragging={drag !== null}>
      <div class="handle" role="button" tabindex="0" aria-label="Resize panel"
        onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp}>
        <span class="grip"></span>
        {#if !selected}<span class="peek"><strong>{fmt(inView.length)}</strong> in map view <span class="of">of {fmt(matches.length)} matching</span></span>{/if}
      </div>
      {#if !selected}<ProtoChips bind:filters />{/if}
      {@render panel()}
    </section>
  {:else}
    <section class="panel panel-host">{@render panel()}</section>
  {/if}

  <div class="proto-flag">PROTOTYPE</div>
</main>

<style>
  main { position: relative; height: 100%; overflow: hidden; font-size: 15px; }
  .panel-host { display: flex; flex-direction: column; background: #fff; overflow: hidden; z-index: 2; }
  .panel { position: absolute; top: 10px; bottom: 10px; left: 10px; width: 380px; border-radius: 12px; box-shadow: 0 2px 14px rgb(0 0 0 / 0.22); }
  .body { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .scroll { flex: 1; overflow-y: auto; min-height: 0; }
  .overlay { position: absolute; inset: 0; background: #fff; z-index: 3; }

  .quickbar { display: flex; gap: 6px; padding: 8px 16px 4px; overflow-x: auto; scrollbar-width: none; }
  .qf { flex: none; font: inherit; font-size: 0.82rem; padding: 6px 12px; border-radius: 999px; border: 1px solid #c8ced5; background: #fff; cursor: pointer; white-space: nowrap; }
  .qf span { font-size: 0.65rem; color: #5b6673; }
  .qf.active { border-color: #1d5fd1; background: #eef3fc; color: #17468f; font-weight: 600; }
  .qf.open { box-shadow: 0 0 0 2px #1d5fd1 inset; }
  .qf.all { margin-left: auto; }
  b { display: inline-block; margin-left: 6px; min-width: 18px; padding: 0 5px; border-radius: 9px; background: #1d5fd1; color: #fff; font-size: 0.72rem; text-align: center; }

  .popover { margin: 4px 12px; border: 1px solid #e6e9ed; border-radius: 10px; box-shadow: 0 6px 18px rgb(0 0 0 / 0.12); background: #fff; position: relative; z-index: 4; }
  .popfoot { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-top: 1px solid #e6e9ed; font-size: 0.8rem; color: #5b6673; }
  .done { font: inherit; font-weight: 600; padding: 6px 14px; border: 0; border-radius: 8px; background: #1d5fd1; color: #fff; cursor: pointer; }

  .allfilters { position: absolute; inset: 0; z-index: 6; background: #fff; display: flex; flex-direction: column; }
  .allfilters header { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid #e6e9ed; }
  .allfilters h2 { margin: 0; font-size: 1.05rem; }
  .x { width: 36px; height: 36px; border-radius: 50%; border: 0; background: #f3f5f7; font-size: 1.3rem; cursor: pointer; }
  .allfilters footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-top: 1px solid #e6e9ed; }
  .clearall { font: inherit; border: 0; background: none; text-decoration: underline; cursor: pointer; }
  .show { flex: 1; font: inherit; font-weight: 600; padding: 12px; border: 0; border-radius: 8px; background: #1d5fd1; color: #fff; cursor: pointer; }

  .sheet { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 14px 14px 0 0; box-shadow: 0 -2px 14px rgb(0 0 0 / 0.22); transition: height 0.2s ease; }
  .sheet.dragging { transition: none; }
  .handle { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 16px 0; cursor: grab; touch-action: none; }
  .grip { width: 40px; height: 5px; border-radius: 3px; background: #c8ced5; }
  .peek { font-size: 0.85rem; }
  .of { color: #8792a0; }
  .mobile :global(.maplibregl-ctrl-bottom-right) { display: none; }

  .proto-flag { position: fixed; right: 56px; top: 10px; z-index: 50; padding: 4px 10px; border-radius: 6px; background: #111; color: #f5c400; font: 700 0.72rem system-ui, sans-serif; letter-spacing: 0.08em; border: 2px dashed #f5c400; }
  @media (max-width: 640px) { .proto-flag { right: auto; left: 10px; } }
</style>
