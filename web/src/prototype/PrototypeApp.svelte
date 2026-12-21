<script lang="ts">
  // PROTOTYPE — throwaway. Three layout variants for picking a resort, on real data.
  //   A: one left panel with Filters | Results tabs (the design agreed in grilling)
  //   B: one scrolling column (search, collapsible filters, chips, list)
  //   C: filters on the left, results on the right, map in the middle
  // On mobile all three use the same 3-snap bottom sheet; C falls back to A's tabs there.
  import { onMount } from 'svelte'
  import type { LngLatBounds } from 'maplibre-gl'
  import { DATA_URL } from '../lib/data'
  import { createSearch, type SearchResult } from '../lib/search'
  import type { AreaCollection } from '../lib/types'
  import ProtoMap from './ProtoMap.svelte'
  import ProtoFilters from './ProtoFilters.svelte'
  import ProtoResults from './ProtoResults.svelte'
  import ProtoChips from './ProtoChips.svelte'
  import ProtoCard from './ProtoCard.svelte'
  import ProtoSearch from './ProtoSearch.svelte'
  import PrototypeSwitcher from './PrototypeSwitcher.svelte'
  import { emptyProtoFilters, matchesProto, toProto, type ProtoArea, type SortKey } from './protoData'

  const VARIANTS = [
    { key: 'A', name: 'Tabbed panel' },
    { key: 'B', name: 'Single column' },
    { key: 'C', name: 'Filters left, results right' },
  ]
  let variant = $state(new URLSearchParams(location.search).get('variant') ?? 'A')
  const setVariant = (key: string): void => {
    variant = key
    const params = new URLSearchParams(location.search)
    params.set('variant', key)
    history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`)
  }

  let areas = $state<ProtoArea[]>([])
  let filters = $state(emptyProtoFilters())
  let sort = $state<SortKey>('piste')
  let bounds = $state<LngLatBounds | null>(null)
  let selectedId = $state<string | null>(null)
  let hoverId = $state<string | null>(null)
  let tab = $state<'filters' | 'results'>('results')
  let filtersOpen = $state(false)
  let snap = $state<'peek' | 'half' | 'full'>('half')
  let mobile = $state(false)
  let map: ProtoMap

  const matches = $derived(areas.filter((a) => matchesProto(a, filters)))
  const matchIds = $derived(new Set(matches.map((a) => a.id)))
  const inView = $derived(bounds ? matches.filter((a) => bounds!.contains([a.lng, a.lat])) : matches)
  const selected = $derived(areas.find((a) => a.id === selectedId) ?? null)
  const search = $derived(createSearch(areas.map((a) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [a.lng, a.lat] }, properties: a }))))
  const activeCount = $derived(
    (filters.high > 0 ? 1 : 0) + (filters.piste[0] > 0 || filters.piste[1] < 11 ? 1 : 0) +
      (filters.vertical[0] > 0 || filters.vertical[1] < 9 ? 1 : 0) + (filters.snow > 0 ? 1 : 0) + (filters.glacier ? 1 : 0) + filters.levels.length,
  )

  const SHEET = { peek: 132, half: 0.5, full: 0.92 }
  let vh = $state(window.innerHeight)
  let drag = $state<number | null>(null)
  const sheetPx = $derived(drag ?? (snap === 'peek' ? SHEET.peek : vh * SHEET[snap]))
  const padding = $derived(
    mobile
      ? { left: 0, right: 0, top: 0, bottom: sheetPx }
      : variant === 'C' ? { left: 340, right: 380, top: 0, bottom: 0 } : { left: 400, right: 0, top: 0, bottom: 0 },
  )

  const select = (a: ProtoArea): void => {
    selectedId = a.id
    if (mobile && snap !== 'half') snap = 'half'
    queueMicrotask(() => map.focus(a))
  }
  const pick = (r: SearchResult): void => {
    const a = areas.find((x) => x.id === r.areaId)
    if (a) select(a)
  }

  let startY = 0
  let startH = 0
  const onDown = (e: PointerEvent): void => {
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
    fetch(DATA_URL).then((r) => r.json()).then((d: AreaCollection) => (areas = d.features.map(toProto)))
  })
</script>

{#snippet results()}
  <ProtoChips bind:filters />
  <ProtoResults areas={inView} total={matches.length} altitude={filters.altitude} bind:sort {hoverId}
    onhover={(id) => (hoverId = id)} onselect={select} />
{/snippet}

{#snippet card(a: ProtoArea)}
  <ProtoCard area={a} altitude={filters.altitude} onback={() => (selectedId = null)} />
{/snippet}

{#snippet tabbed()}
  <ProtoSearch {search} onpick={pick} onfocus={() => mobile && (snap = 'full')} />
  {#if selected}
    <div class="scroll">{@render card(selected)}</div>
  {:else}
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={tab === 'filters'} class:on={tab === 'filters'} onclick={() => (tab = 'filters')}>
        Filters{#if activeCount}<b>{activeCount}</b>{/if}
      </button>
      <button role="tab" aria-selected={tab === 'results'} class:on={tab === 'results'} onclick={() => (tab = 'results')}>
        Results <b>{inView.length}</b>
      </button>
    </div>
    <div class="scroll">
      {#if tab === 'filters'}
        <ProtoFilters bind:filters {areas} />
        <button type="button" class="cta" onclick={() => (tab = 'results')}>Show {inView.length} areas in view</button>
      {:else}
        {@render results()}
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet column()}
  <ProtoSearch {search} onpick={pick} onfocus={() => mobile && (snap = 'full')} />
  <div class="scroll">
    {#if selected}
      {@render card(selected)}
    {:else}
      <button type="button" class="summary" onclick={() => (filtersOpen = !filtersOpen)} aria-expanded={filtersOpen}>
        <span>Filters {#if activeCount}<b>{activeCount}</b>{/if}</span><span>{filtersOpen ? '▴ Hide' : '▾ Show'}</span>
      </button>
      {#if filtersOpen}<ProtoFilters bind:filters {areas} compact />{/if}
      {@render results()}
    {/if}
  </div>
{/snippet}

<main class="v{variant}" class:mobile>
  <ProtoMap bind:this={map} {areas} {matchIds} {selectedId} {hoverId} {padding}
    onselect={(id) => { const a = areas.find((x) => x.id === id); if (a) select(a); else selectedId = null }}
    onhover={(id) => (hoverId = id)} onbounds={(b) => (bounds = b)} />

  {#if mobile}
    <section class="sheet" style:height="{sheetPx}px" class:dragging={drag !== null}>
      <div class="handle" role="button" tabindex="0" aria-label="Resize panel"
        onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp}>
        <span></span>
        {#if snap === 'peek' && drag === null}<small>{inView.length} areas in view · drag up</small>{/if}
      </div>
      {#if variant === 'B'}{@render column()}{:else}{@render tabbed()}{/if}
    </section>
  {:else if variant === 'A'}
    <section class="panel left">{@render tabbed()}</section>
  {:else if variant === 'B'}
    <section class="panel left">{@render column()}</section>
  {:else}
    <section class="panel left narrow">
      <ProtoSearch {search} onpick={pick} />
      <div class="scroll"><ProtoFilters bind:filters {areas} /></div>
    </section>
    <section class="panel right">
      <div class="scroll">
        {#if selected}{@render card(selected)}{:else}{@render results()}{/if}
      </div>
    </section>
  {/if}

  {#if import.meta.env.DEV}
    <PrototypeSwitcher variants={VARIANTS} current={variant} onchange={setVariant} />
  {/if}
</main>

<style>
  main { position: relative; height: 100%; overflow: hidden; font-size: 15px; }
  .panel {
    position: absolute; top: 10px; bottom: 10px; z-index: 2; width: 380px;
    display: flex; flex-direction: column; background: #fff; border-radius: 12px;
    box-shadow: 0 2px 14px rgb(0 0 0 / 0.22); overflow: hidden;
  }
  .panel.left { left: 10px; }
  .panel.narrow { width: 320px; }
  .panel.right { right: 56px; width: 360px; }
  .scroll { flex: 1; overflow-y: auto; min-height: 0; }
  .tabs { display: flex; border-bottom: 1px solid #e6e9ed; margin-top: 8px; }
  .tabs button { flex: 1; font: inherit; font-weight: 600; font-size: 0.9rem; padding: 10px; border: 0; background: none; color: #5b6673; border-bottom: 3px solid transparent; cursor: pointer; }
  .tabs button.on { color: #1b2430; border-bottom-color: #1d5fd1; }
  b { display: inline-block; margin-left: 6px; min-width: 18px; padding: 0 5px; border-radius: 9px; background: #e3ecfb; color: #17468f; font-size: 0.75rem; }
  .cta { position: sticky; bottom: 0; display: block; width: calc(100% - 32px); margin: 0 16px 16px; padding: 12px; font: inherit; font-weight: 600; border: 0; border-radius: 8px; background: #1d5fd1; color: #fff; cursor: pointer; }
  .summary { display: flex; justify-content: space-between; width: calc(100% - 32px); margin: 8px 16px 0; padding: 10px 12px; font: inherit; font-weight: 600; font-size: 0.9rem; border: 1px solid #e6e9ed; border-radius: 8px; background: #f6f8fa; cursor: pointer; }
  .sheet {
    position: absolute; left: 0; right: 0; bottom: 0; z-index: 2; display: flex; flex-direction: column;
    background: #fff; border-radius: 14px 14px 0 0; box-shadow: 0 -2px 14px rgb(0 0 0 / 0.22);
    transition: height 0.2s ease;
  }
  .sheet.dragging { transition: none; }
  .handle { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 0 0; cursor: grab; touch-action: none; }
  .handle span { width: 40px; height: 5px; border-radius: 3px; background: #c8ced5; }
  .handle small { color: #5b6673; font-size: 0.75rem; }
  .mobile :global(.maplibregl-ctrl-bottom-right) { display: none; }
</style>
