<script lang="ts">
  // PROTOTYPE, throwaway. Three desktop layouts for filters, results and resort detail, with real
  // data, switchable via ?variant= on the existing page. Question: can filters and results both be
  // permanently visible, and where should a resort open? State is in memory; phones are not covered.
  import { onMount } from 'svelte'
  import { DATA_URL } from '../lib/data'
  import MapView, { type View } from '../lib/MapView.svelte'
  import { loadOutlines, outlineBounds, type OutlineCollection } from '../lib/outlines'
  import type { Obscured } from '../lib/results'
  import type { AreaCollection } from '../lib/types'
  import { ProtoState } from './state.svelte'
  import Summary from './Summary.svelte'
  import Switcher from './Switcher.svelte'
  import VariantA from './VariantA.svelte'
  import VariantB from './VariantB.svelte'
  import VariantC from './VariantC.svelte'
  import VariantD from './VariantD.svelte'

  const VARIANTS = { D: 'Compact rows, opens in list', A: 'Compact rows, right panel', B: 'Half and half, pin card', C: 'Top bar, opens in list' }
  type Variant = keyof typeof VARIANTS

  const s = new ProtoState()
  const asked = new URLSearchParams(location.search).get('variant') ?? 'D'
  let variant = $state<Variant>(asked in VARIANTS ? (asked as Variant) : 'D')
  let mapView: MapView
  let outlines = $state.raw<OutlineCollection | null>(null)
  let error = $state<string | null>(null)
  let mapHover = $state<string | null>(null)
  // Bumped on every map movement, so the pin-attached card and tooltip follow.
  let moves = $state(0)

  const wide = $derived(s.width >= 1000)
  const obscured = $derived<Obscured>(
    variant === 'A'
      ? { left: 360, bottom: 0, right: s.selected && wide ? 360 : 0 }
      : variant === 'B'
        ? { left: 370, bottom: 0 }
        : variant === 'D'
          ? { left: 360, bottom: 0 }
          : { left: 360, bottom: 0, top: 64 },
  )

  const pointOf = (id: string | null): { x: number; y: number } | null => {
    void moves
    const f = s.feature(id)
    return f ? mapView.project(f.geometry.coordinates as [number, number]) : null
  }
  const pin = $derived(s.selectedId ? pointOf(s.selectedId) : null)
  const tip = $derived(mapHover && mapHover !== s.selectedId ? pointOf(mapHover) : null)
  const tipArea = $derived(s.feature(mapHover)?.properties)

  const needOutlines = async (): Promise<OutlineCollection | null> => (outlines ??= await loadOutlines())

  // The view from before zooming to a resort, restored on close unless the user moves the map.
  let returnView: View | null = null

  s.open = (id) => {
    s.held ??= s.liveIds
    s.selectedId = id
    mapHover = null
    void needOutlines()
    const f = s.feature(id)
    if (f) mapView.reveal(f.geometry.coordinates as [number, number])
  }
  s.close = () => {
    s.selectedId = null
    s.held = null
    if (returnView) mapView.setView(returnView)
    returnView = null
  }
  s.zoomTo = async (id) => {
    returnView ??= mapView.getView()
    s.held = null
    const loaded = await needOutlines()
    const f = s.feature(id)
    const outline = loaded?.features.find((o) => o.properties.id === id)
    if (f) mapView.frame(outline ? outlineBounds(outline.geometry) : null, f.geometry.coordinates as [number, number], true)
  }

  const choose = (key: string): void => {
    variant = key as Variant
    history.replaceState(history.state, '', `${location.pathname}?variant=${key}${location.hash}`)
  }

  onMount(async () => {
    try {
      const response = await fetch(DATA_URL)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      s.areas = (await response.json()) as AreaCollection
    } catch (e) {
      error = String(e)
    }
  })
</script>

<svelte:window
  bind:innerWidth={s.width}
  bind:innerHeight={s.height}
  onkeydown={(e) => {
    if (e.key === 'Escape') s.close()
  }}
/>

<main
  style:--left="{obscured.left}px"
  style:--right="{obscured.right ?? 0}px"
  style:--top="{obscured.top ?? 0}px"
  style:--shift="{(obscured.left - (obscured.right ?? 0)) / 2}px"
>
  <MapView
    bind:this={mapView}
    areas={s.areas}
    {outlines}
    matchIds={s.matchIds}
    labelIds={s.labelIds}
    selectedId={s.selectedId}
    hoverId={s.hoverId}
    {obscured}
    onselect={(id) => (id === null ? s.close() : s.open(id))}
    onhover={(id) => {
      s.hoverId = id
      mapHover = id
      if (id !== null) void needOutlines()
    }}
    onview={(scope) => (s.scope = scope)}
    onmove={() => moves++}
    onusermove={() => {
      s.held = null
      returnView = null
    }}
  />

  {#if variant === 'D'}
    <VariantD {s} />
  {:else if variant === 'A'}
    <VariantA {s} {wide} />
  {:else if variant === 'B'}
    <VariantB {s} {pin} />
  {:else}
    <VariantC {s} />
  {/if}

  {#if tip && tipArea}
    <div class={['tip', { below: tip.y < 180 }]} style:left="{tip.x}px" style:top="{tip.y}px">
      <Summary area={tipArea} altitude={s.filters.altitude} />
    </div>
  {/if}

  {#if error}<p class="error" role="alert">Could not load ski area data ({error}).</p>{/if}

  <Switcher variants={VARIANTS} current={variant} onchange={choose} />
</main>

<style>
  main {
    position: relative;
    height: 100%;
    overflow: hidden;
  }

  .tip {
    position: absolute;
    z-index: 1;
    width: 240px;
    transform: translate(-50%, calc(-100% - 22px));
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.3);
    pointer-events: none;
  }

  .tip.below {
    transform: translate(-50%, 22px);
  }

  .error {
    position: absolute;
    top: 80px;
    left: 50%;
    z-index: 30;
    padding: 8px 16px;
    background: #fde8e6;
  }

  /* Keep the zoom buttons and the credits in the uncovered part of the map (#35). */
  main :global(.maplibregl-ctrl-top-right) {
    top: var(--top);
    right: var(--right);
  }

  main :global(.maplibregl-ctrl-bottom-right) {
    right: var(--right);
    max-width: calc(100% - var(--left) - var(--right));
  }
</style>
