<script module lang="ts">
  // PROTOTYPE, throwaway. Third round: twilight map, white fixed-size markers, no glow.
  // Do thin outlines set areas off from the snow (`?edges=`), and the panel be dark (`?panel=`)?
</script>

<script lang="ts">
  import * as maplibregl from 'maplibre-gl'
  import { untrack } from 'svelte'
  import { ACTIVE_NAMES, BORDER, BORDER_EDGE, LIFTS, NAMES, OUTLINE_SOURCE } from '../lib/layers'
  import { palette, startDark } from './palettes'

  let { map, shownIds, left }: { map: maplibregl.Map; shownIds: Set<string>; left: number } = $props()

  let zoom = $state(untrack(() => map.getZoom()))
  let drawn = $state(0)

  // A dot with an edge, at twice its size for sharp screens.
  const dot = (): ImageData => {
    const c = document.createElement('canvas')
    c.width = c.height = 24
    const x = c.getContext('2d')!
    x.arc(12, 12, 8.5, 0, 2 * Math.PI)
    x.fillStyle = palette.marker
    x.fill()
    x.lineWidth = 3
    x.strokeStyle = palette.markerEdge
    x.stroke()
    return x.getImageData(0, 0, 24, 24)
  }

  untrack(() => {
    if (palette.basemap === 'dark')
      for (const l of map.getStyle().layers)
        if (l.type === 'symbol' && l['source-layer'] === 'place') map.setPaintProperty(l.id, 'text-color', palette.tint?.place ?? '#94a0b3')
    const { tint } = palette
    if (tint)
      for (const l of map.getStyle().layers) {
        const source = 'source-layer' in l ? l['source-layer'] : undefined
        if (l.type === 'background') map.setPaintProperty(l.id, 'background-color', tint.land)
        else if (l.type === 'fill' && source === 'water') map.setPaintProperty(l.id, 'fill-color', tint.water)
        else if (l.type === 'fill' && ['landcover', 'landuse'].includes(source!)) map.setPaintProperty(l.id, 'fill-color', tint.wood)
        else if (l.type === 'fill' && source === 'building') map.setPaintProperty(l.id, 'fill-color', tint.road)
        else if (l.type === 'line' && source === 'waterway') map.setPaintProperty(l.id, 'line-color', tint.water)
        else if (l.type === 'line' && source === 'transportation') map.setPaintProperty(l.id, 'line-color', tint.road)
        else if (l.type === 'line' && source === 'boundary') map.setPaintProperty(l.id, 'line-color', tint.border)
      }
    map.addImage('proto-dot', dot(), { pixelRatio: 2 })
  })

  let dark = $state(startDark)
  $effect(() => {
    document.documentElement.dataset['panel'] = dark ? 'dark' : 'light'
  })
  const setParam = (key: string, value: string): void => {
    const params = new URLSearchParams(location.search)
    params.set(key, value)
    history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`)
  }
  const setDark = (on: boolean): void => {
    dark = on
    setParam('panel', on ? 'dark' : 'light')
  }
  // Sets the white areas off from the snow, until their pistes show.
  const EDGES = 'proto-edges'
  const EDGE_KINDS = { white: 'White', dark: 'Dark', off: 'Off' }
  type Edges = keyof typeof EDGE_KINDS
  const askedEdges = new URLSearchParams(location.search).get('edges') ?? ''
  let edges = $state<Edges>(askedEdges in EDGE_KINDS ? (askedEdges as Edges) : 'white')
  untrack(() => {
    map.addLayer({ id: EDGES, type: 'line', source: OUTLINE_SOURCE, minzoom: 6.5, layout: { 'line-join': 'round' },
      paint: {} }, LIFTS)
  })
  $effect(() => {
    const ids = [...shownIds]
    map.setFilter(EDGES, ids.length ? ['match', ['get', 'id'], ids, true, false] : ['boolean', false])
  })
  $effect(() => {
    map.setLayoutProperty(EDGES, 'visibility', edges === 'off' ? 'none' : 'visible')
    const white = edges === 'white'
    map.setPaintProperty(EDGES, 'line-color', white ? '#ffffff' : '#0f1626')
    map.setPaintProperty(EDGES, 'line-width', ['interpolate', ['linear'], ['zoom'], 7, 0.8, 9, 1.5])
    map.setPaintProperty(EDGES, 'line-opacity', white
      ? ['interpolate', ['linear'], ['zoom'], 6.5, 0, 7.5, 1]
      : ['interpolate', ['linear'], ['zoom'], 6.5, 0, 7.5, 0.9, 9, 0.9, 10.5, 0.4])
  })
  const setEdges = (kind: Edges): void => {
    edges = kind
    setParam('edges', kind)
  }

  // The open area keeps the same outline as the rest, with its brighter fill.
  untrack(() => {
    for (const id of [BORDER, BORDER_EDGE]) map.setLayoutProperty(id, 'visibility', 'none')
  })

  // The marker and the name are one symbol: larger resorts first, and a name gives way before its marker.
  untrack(() => {
    map.setLayoutProperty(NAMES, 'icon-image', 'proto-dot')
    map.setLayoutProperty(NAMES, 'text-optional', true)
    map.setLayoutProperty(NAMES, 'icon-padding', 1)
    map.setPaintProperty(NAMES, 'icon-opacity', ['interpolate', ['linear'], ['zoom'], 8, 1, 9, 0])
    for (const id of [NAMES, ACTIVE_NAMES]) map.setLayoutProperty(id, 'text-variable-anchor', ['top', 'bottom', 'left', 'right'])
  })

  $effect(() => {
    const onZoom = () => (zoom = map.getZoom())
    const onIdle = () => (drawn = new Set(map.queryRenderedFeatures({ layers: [NAMES] }).map((f) => f.properties['id'])).size)
    map.on('zoom', onZoom)
    map.on('idle', onIdle)
    return () => {
      map.off('zoom', onZoom)
      map.off('idle', onIdle)
    }
  })

</script>

<div class="proto-bar" style:--left="{left}px">
  <span>Area outlines</span>
  {#each Object.entries(EDGE_KINDS) as [kind, label] (kind)}
    <button class={{ on: edges === kind }} aria-pressed={edges === kind} onclick={() => setEdges(kind as Edges)}>{label}</button>
  {/each}
  <span>Panel</span>
  <button class={{ on: dark }} aria-pressed={dark} onclick={() => setDark(true)}>Dark</button>
  <button class={{ on: !dark }} aria-pressed={!dark} onclick={() => setDark(false)}>Light</button>
  <span class="state">zoom {zoom.toFixed(1)} · {drawn} drawn of {shownIds.size}</span>
</div>

<style>
  .proto-bar {
    position: absolute; bottom: 34px; left: calc((100% + var(--left)) / 2); z-index: 4; transform: translateX(-50%);
    display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; border: 1px solid #5d6f8f;
    background: #14202e; color: #fff; box-shadow: 0 4px 16px rgb(0 0 0 / 0.4); font-size: 0.8rem; white-space: nowrap;
  }
  button { border: 0; border-radius: 99px; padding: 4px 10px; background: #33475e; color: #fff; cursor: pointer; }
  button.on { background: #fff; color: #14202e; }
  .state { color: #a9bacb; font-variant-numeric: tabular-nums; }
  @media (max-width: 640px) {
    .proto-bar { top: 60px; bottom: auto; left: 50%; max-width: 75vw; flex-wrap: wrap; justify-content: center; border-radius: 16px; }
  }
</style>
