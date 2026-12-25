<script module lang="ts">
  // PROTOTYPE, throwaway. Question: how should resorts look from far away?
  // Three variants and today's map, on the existing page, switchable via `?variant=`.
  const VARIANTS = { A: 'Merged regions', B: 'Grouped points', C: 'Piste glow', now: 'Today’s map' }
  type Variant = keyof typeof VARIANTS
  const KEYS = Object.keys(VARIANTS) as Variant[]
</script>

<script lang="ts">
  import * as maplibregl from 'maplibre-gl'
  import { untrack } from 'svelte'
  import { EMPTY, FILL_OPACITY, fillOpacity } from '../lib/mapLayers'
  import { FILLS, SOURCE } from '../lib/layers'
  import type { OutlineCollection } from '../lib/outlines'
  import type { AreaProperties } from '../lib/types'
  import { END, prepare, regionsAt, STEPS, type RegionProps } from './regions'

  let { map, outlines, areaById, shownIds, mouse, left, nameIds = $bindable() }: {
    map: maplibregl.Map
    outlines: OutlineCollection | null
    areaById: Map<string, AreaProperties>
    shownIds: Set<string>
    mouse: maplibregl.Point | null
    left: number
    // The areas to name, or null for all of them.
    nameIds: Set<string> | null
  } = $props()

  const asked = new URLSearchParams(location.search).get('variant') as Variant
  let variant = $state<Variant>(KEYS.includes(asked) ? asked : 'A')
  let reachKm = $state(7)
  let zoom = $state(untrack(() => map.getZoom()))
  let hovered = $state.raw<RegionProps | null>(null)
  type Expression = maplibregl.ExpressionSpecification

  const grouped = $derived(variant === 'A' || variant === 'B')
  const step = $derived(STEPS.reduce((a, b) => (Math.abs(b - zoom) < Math.abs(a - zoom) ? b : a)))
  const far = $derived(zoom < END - 0.25)
  const prepared = $derived(outlines ? prepare(outlines) : [])
  const built = $derived.by(() => {
    const start = performance.now()
    const shapes = prepared.filter((s) => shownIds.has(s.id))
    const all = grouped && shapes.length > 0 ? STEPS.map((s) => regionsAt(s, shapes, areaById, reachKm)) : []
    return { all, ms: performance.now() - start }
  })
  const current = $derived(built.all[STEPS.indexOf(step)]?.shapes.map((f) => f.properties) ?? [])

  // Each set shows at its own zoom and cross-fades into the next.
  const atStep = (value: number): Expression =>
    ['interpolate', ['linear'], ['zoom'],
      ...STEPS.flatMap((s) => [s, ['case', ['==', ['get', 'step'], s], value, 0]]), END, 0] as unknown as Expression

  untrack(() => {
    const amber = '#ffb000'
    map.addSource('proto-shapes', { type: 'geojson', data: EMPTY, tolerance: 0.2 })
    map.addSource('proto-points', { type: 'geojson', data: EMPTY })
    map.addLayer({ id: 'proto-A', type: 'fill', source: 'proto-shapes',
      paint: { 'fill-color': amber, 'fill-opacity': atStep(0.8), 'fill-antialias': false } }, FILLS)
    map.addLayer({ id: 'proto-hover', type: 'fill', source: 'proto-shapes', filter: ['boolean', false],
      paint: { 'fill-color': amber, 'fill-opacity': 0.4, 'fill-antialias': false } }, FILLS)
    map.addLayer({ id: 'proto-B', type: 'circle', source: 'proto-points',
      layout: { 'circle-sort-key': ['-', 0, ['get', 'km']] },
      paint: { 'circle-color': amber, 'circle-opacity': atStep(0.85), 'circle-stroke-color': '#14202e',
        'circle-stroke-width': 1.2, 'circle-stroke-opacity': atStep(0.8),
        'circle-radius': ['min', 26, ['+', 3, ['*', 0.5, ['sqrt', ['get', 'km']]]]] } }, 'area-names')
    map.addLayer({ id: 'proto-C', type: 'heatmap', source: SOURCE, maxzoom: 8.5,
      paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'piste_km'], 0, 0.12, 50, 0.4, 300, 1],
        'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 4, 9, 6, 22, 8, 70],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 0.8, 8, 1.6],
        'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 6.5, 0.85, 8.5, 0],
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
          0, 'rgba(255,176,0,0)', 0.12, 'rgba(255,176,0,0.55)', 0.5, '#ff9500', 1, '#fff3c4'],
      } }, FILLS)
  })

  $effect(() => {
    const onZoom = () => (zoom = map.getZoom())
    map.on('zoom', onZoom)
    return () => map.off('zoom', onZoom)
  })

  $effect(() => {
    const collect = (kind: 'shapes' | 'points') => ({ type: 'FeatureCollection' as const, features: built.all.flatMap((r) => r[kind] as GeoJSON.Feature[]) })
    map.getSource<maplibregl.GeoJSONSource>('proto-shapes')?.setData(collect('shapes'))
    map.getSource<maplibregl.GeoJSONSource>('proto-points')?.setData(collect('points'))
  })

  $effect(() => {
    for (const k of ['A', 'B', 'C']) map.setLayoutProperty(`proto-${k}`, 'visibility', variant === k ? 'visible' : 'none')
    map.setPaintProperty(FILLS, 'fill-opacity', variant === 'now' ? FILL_OPACITY : fillOpacity([END - 1, END]))
  })

  $effect(() => {
    const ids = [...shownIds]
    map.setFilter('proto-C', ids.length ? ['match', ['get', 'id'], ids, true, false] : ['boolean', false])
  })

  // One name a region, and further out only the regions with the most pistes.
  $effect(() => {
    const least = 400 * 2 ** (-(step - 4) * 1.2)
    nameIds = grouped && far && built.all.length ? new Set(current.filter((r) => r.km >= least).map((r) => r.leader)) : null
  })

  export const hidesOutlines = (): boolean => variant !== 'now' && map.getZoom() < END - 0.5

  export const regionAt = (point: maplibregl.Point): RegionProps | null => {
    if (!grouped || !far) return null
    return (map.queryRenderedFeatures(point, { layers: [`proto-${variant}`] }).find((f) => f.properties['step'] === step)
      ?.properties as RegionProps | undefined) ?? null
  }

  export const zoomTo = (region: RegionProps): void => {
    const target = map.cameraForBounds(JSON.parse(region.bbox) as [[number, number], [number, number]], { padding: 40, maxZoom: 10, bearing: map.getBearing() })
    // Always a clear step in, however wide the region is.
    if (target?.center) map.flyTo({ center: target.center, zoom: Math.max(target.zoom ?? 0, map.getZoom() + 1) })
  }

  $effect(() => {
    void zoom
    const region = mouse ? regionAt(mouse) : null
    if (region?.key === untrack(() => hovered?.key)) return
    hovered = region
  })

  $effect(() => {
    map.setFilter('proto-hover', hovered && variant === 'A' ? ['==', ['get', 'key'], hovered.key] : ['boolean', false])
  })

  const go = (by: number): void => {
    variant = KEYS[(KEYS.indexOf(variant) + by + KEYS.length) % KEYS.length]!
    const params = new URLSearchParams(location.search)
    params.set('variant', variant)
    history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`)
  }
  const onkeydown = (e: KeyboardEvent): void => {
    const on = document.activeElement
    if (on instanceof HTMLInputElement || on?.classList.contains('maplibregl-canvas')) return
    if (e.key === 'ArrowLeft') go(-1)
    if (e.key === 'ArrowRight') go(1)
  }
</script>

<svelte:window {onkeydown} />

{#if mouse && hovered}
  <div class="tip" style:left="{mouse.x + 14}px" style:top="{mouse.y + 14}px">
    <b>{hovered.leaderName}</b>
    {#if hovered.count > 1}<span>and {hovered.count - 1} more ski {hovered.count === 2 ? 'area' : 'areas'}</span>{/if}
    <span>{Math.round(hovered.km)} km of piste · click to zoom</span>
  </div>
{/if}

<div class="bar" style:--left="{left}px">
  <button onclick={() => go(-1)} aria-label="Previous variant">←</button>
  <strong>{variant === 'now' ? '' : `${variant} · `}{VARIANTS[variant]}</strong>
  <button onclick={() => go(1)} aria-label="Next variant">→</button>
  {#if grouped}
    <label>Join within <input type="range" min="2" max="16" bind:value={reachKm} /> {reachKm} km</label>
  {/if}
  <span class="state">
    zoom {zoom.toFixed(1)}{#if grouped} · {far ? `${current.length} regions` : 'real outlines'} · merged in {Math.round(built.ms)} ms{/if}
  </span>
</div>

<style>
  .bar {
    position: absolute; bottom: 34px; left: calc((100% + var(--left)) / 2); z-index: 4; transform: translateX(-50%);
    display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-radius: 999px;
    background: #14202e; color: #fff; box-shadow: 0 4px 16px rgb(0 0 0 / 0.4); font-size: 0.8rem; white-space: nowrap;
  }
  .bar button { border: 0; border-radius: 99px; padding: 4px 10px; background: #33475e; color: #fff; cursor: pointer; }
  .bar strong { min-width: 125px; text-align: center; }
  .bar label { display: flex; align-items: center; gap: 6px; }
  .bar input { width: 90px; }
  .state { color: #a9bacb; font-variant-numeric: tabular-nums; }
  .tip {
    position: absolute; z-index: 3; display: flex; flex-direction: column; max-width: 220px; padding: 6px 8px;
    border-radius: 6px; background: #fff; box-shadow: 0 1px 8px rgb(0 0 0 / 0.3); font-size: 0.75rem; pointer-events: none;
  }
  @media (max-width: 640px) {
    .bar { top: 60px; bottom: auto; left: 50%; max-width: 80vw; flex-wrap: wrap; justify-content: center; border-radius: 16px; }
  }
</style>
