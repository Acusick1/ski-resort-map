<script module lang="ts">
  import type { LngLatLike } from 'maplibre-gl'

  export type View = { center: LngLatLike; zoom: number }
</script>

<script lang="ts">
  import { onMount } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import {
    ACTIVE,
    CONTEXT,
    DOTS,
    INTERACTIVE,
    OUTLINE_FILL,
    OUTLINE_LINE,
    OUTLINE_SOURCE,
    PIN_LABELS,
    PINS,
    SOURCE,
  } from './layers'
  import type { Bounds, OutlineCollection } from './outlines'
  import { scopeToView, type Obscured, type Scope } from './results'
  import { UNNAMED, type AreaCollection } from './types'

  let {
    areas,
    outlines,
    matchIds,
    labelIds,
    selectedId,
    hoverId,
    obscured,
    onselect,
    onhover,
    onview,
    onmove,
    onusermove,
  }: {
    areas: AreaCollection | null
    outlines: OutlineCollection | null
    matchIds: Set<string>
    labelIds: Set<string>
    selectedId: string | null
    hoverId: string | null
    obscured: Obscured
    onselect: (id: string | null) => void
    onhover: (id: string | null) => void
    // Called once per map move with a function that keeps the areas in the unobscured view.
    onview: (scope: Scope) => void
    onmove?: () => void
    onusermove?: () => void
  } = $props()

  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href)

  const EMPTY: AreaCollection = { type: 'FeatureCollection', features: [] }
  const NO_OUTLINES: OutlineCollection = { type: 'FeatureCollection', features: [] }
  const NONE: maplibregl.ExpressionSpecification = ['boolean', false]

  // `match` looks ids up in a table, so large id sets stay cheap to filter on. Its labels must be unique.
  const idIn = (ids: Iterable<string>): maplibregl.ExpressionSpecification => {
    const list = [...new Set(ids)]
    return list.length === 0 ? NONE : ['match', ['get', 'id'], list, true, false]
  }
  const not = (f: maplibregl.ExpressionSpecification): maplibregl.ExpressionSpecification => ['!', f]

  const byZoom = (low: number, high: number): maplibregl.ExpressionSpecification => [
    'interpolate',
    ['linear'],
    ['zoom'],
    4,
    low,
    10,
    high,
  ]

  const pinRadius = (extra: number): maplibregl.ExpressionSpecification => [
    'interpolate',
    ['linear'],
    ['get', 'piste_km'],
    10,
    6 + extra,
    100,
    10 + extra,
    500,
    17 + extra,
  ]

  const padding = (): maplibregl.PaddingOptions => ({
    left: obscured.left,
    bottom: obscured.bottom,
    top: obscured.top ?? 0,
    right: obscured.right ?? 0,
  })

  let container: HTMLDivElement
  let map: maplibregl.Map | undefined = $state()
  let ready = $state(false)
  // A frame asked for before the style loads, such as a deep link's, waits for it.
  let pendingFrame: (() => void) | null = null
  // The frame whose flight is under way, to redo if the padding changes before it lands.
  let flyingFrame: (() => void) | null = null

  const visibleRect = (width: number, height: number) => ({
    left: obscured.left,
    top: obscured.top ?? 0,
    right: width - (obscured.right ?? 0),
    bottom: height - obscured.bottom,
  })

  const emitView = (): void => {
    if (!map) return
    const m = map
    const { clientWidth: width, clientHeight: height } = container
    const rect = visibleRect(width, height)
    onview((features) => scopeToView(features, (c) => m.project(c), rect))
  }

  onMount(() => {
    const instance = new maplibregl.Map({
      container,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [10, 47],
      zoom: 4.5,
      attributionControl: false,
      hash: 'map',
    })
    instance.addControl(
      new maplibregl.AttributionControl({
        customAttribution:
          '<a href="https://openskimap.org" target="_blank" rel="noopener">OpenSkiMap</a> · ' +
          'Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL), including glacier outlines',
      }),
    )
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

    // PROTOTYPE: style.load, not load, so pins don't wait for the basemap tiles (#33).
    instance.once('style.load', () => {
      instance.addSource(OUTLINE_SOURCE, { type: 'geojson', data: NO_OUTLINES })
      instance.addLayer({
        id: OUTLINE_FILL,
        type: 'fill',
        source: OUTLINE_SOURCE,
        filter: NONE,
        paint: { 'fill-color': '#f08c00', 'fill-opacity': 0.12 },
      })
      instance.addLayer({
        id: OUTLINE_LINE,
        type: 'line',
        source: OUTLINE_SOURCE,
        filter: NONE,
        paint: { 'line-color': '#c26f00', 'line-width': 2 },
      })
      instance.addSource(SOURCE, { type: 'geojson', data: EMPTY, promoteId: 'id' })
      instance.addLayer({
        id: CONTEXT,
        type: 'circle',
        source: SOURCE,
        filter: NONE,
        paint: {
          'circle-color': '#9aa4ae',
          'circle-opacity': 0.5,
          'circle-radius': byZoom(2, 4),
        },
      })
      instance.addLayer({
        id: DOTS,
        type: 'circle',
        source: SOURCE,
        filter: NONE,
        paint: {
          'circle-color': '#e8472f',
          'circle-opacity': 0.8,
          'circle-radius': byZoom(3, 6),
          'circle-stroke-width': 1,
          'circle-stroke-color': '#fff',
        },
      })
      instance.addLayer({
        id: PINS,
        type: 'circle',
        source: SOURCE,
        filter: NONE,
        // Larger areas draw on top.
        layout: { 'circle-sort-key': ['get', 'piste_km'] },
        paint: {
          'circle-color': '#e8472f',
          'circle-radius': pinRadius(0),
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      })
      instance.addLayer({
        id: ACTIVE,
        type: 'circle',
        source: SOURCE,
        filter: NONE,
        paint: {
          'circle-color': '#f08c00',
          'circle-radius': pinRadius(4),
          'circle-stroke-width': 3,
          'circle-stroke-color': '#1b2430',
        },
      })
      instance.addLayer({
        id: PIN_LABELS,
        type: 'symbol',
        source: SOURCE,
        filter: NONE,
        layout: {
          'text-field': ['coalesce', ['get', 'name'], UNNAMED],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['get', 'piste_km'], 10, 11, 300, 14],
          // A fixed position keeps each label visibly tied to its pin; labels that collide are hidden.
          'text-anchor': 'top',
          'text-radial-offset': 1.1,
          'text-max-width': 14,
          // Larger areas win label collisions.
          'symbol-sort-key': ['-', ['get', 'piste_km']],
        },
        paint: {
          'text-color': '#1b2430',
          'text-halo-color': '#fff',
          'text-halo-width': 2,
        },
      })

      const hitId = (point: maplibregl.Point): string | null => {
        const [hit] = instance.queryRenderedFeatures(point, { layers: INTERACTIVE })
        return hit ? (hit.properties['id'] as string) : null
      }

      let hovered: string | null = null
      const setHover = (id: string | null): void => {
        instance.getCanvas().style.cursor = id === null ? '' : 'pointer'
        if (id === hovered) return
        hovered = id
        onhover(id)
      }
      instance.on('mousemove', (e) => setHover(hitId(e.point)))
      instance.on('mouseout', () => setHover(null))
      instance.on('click', (e) => onselect(hitId(e.point)))
      // A resize changes the view without a move.
      instance.on('moveend', () => {
        flyingFrame = null
        emitView()
      })
      instance.on('resize', emitView)
      instance.on('move', () => onmove?.())
      // Only moves made by the user carry the DOM event.
      instance.on('movestart', (e) => {
        if (e.originalEvent) onusermove?.()
      })

      // The first padding applies at once; later changes ease.
      instance.setPadding(padding())
      ready = true
      pendingFrame?.()
      pendingFrame = null
      emitView()
    })

    if (import.meta.env.VITE_E2E) {
      ;(window as unknown as { __map: maplibregl.Map }).__map = instance
    }
    map = instance
    return () => instance.remove()
  })

  export function isMoving(): boolean {
    return map?.isMoving() ?? false
  }

  export function project(point: [number, number]): { x: number; y: number } | null {
    return map ? map.project(point) : null
  }

  // PROTOTYPE: once any padding change has eased, pans only if the point is hidden.
  export function reveal(point: [number, number]): void {
    setTimeout(() => {
      if (!map) return
      const { x, y } = map.project(point)
      const r = visibleRect(container.clientWidth, container.clientHeight)
      const m = 40
      if (x > r.left + m && x < r.right - m && y > r.top + m && y < r.bottom - m) return
      map.easeTo({ center: point })
    }, 260)
  }

  export function getView(): View | null {
    return map ? { center: map.getCenter(), zoom: map.getZoom() } : null
  }

  export function setView(view: View): void {
    map?.jumpTo({ ...view, padding: padding() })
  }

  // Fits the outline, or without one centres the point, in the part the panel doesn't cover:
  // `fitBounds` padding adds to the map's padding.
  export function frame(bounds: Bounds | null, center: [number, number], animate: boolean): void {
    const run = (): void => {
      if (!map) return
      const duration = animate ? undefined : 0
      map.setPadding(padding())
      if (bounds) map.fitBounds(bounds, { padding: 40, maxZoom: 13, duration })
      else map.flyTo({ center, zoom: Math.max(map.getZoom(), 10), duration })
      if (map.isMoving()) flyingFrame = run
    }
    if (ready) run()
    else pendingFrame = run
  }

  $effect(() => {
    if (!map || !ready) return
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData(areas ?? EMPTY)
  })

  // Keep the map's centre in the part the panel doesn't cover. The padding change is a move,
  // so its moveend updates the view.
  $effect(() => {
    if (!map || !ready) return
    const next = padding()
    const now = map.getPadding()
    // `frame` may already have set it, and easing then would cut its flight short.
    if (
      now.left === next.left &&
      now.bottom === next.bottom &&
      now.right === next.right &&
      now.top === next.top
    )
      return
    if (flyingFrame) flyingFrame()
    else map.easeTo({ padding: next, duration: 200 })
  })

  $effect(() => {
    if (!map || !ready) return
    const matched = idIn(matchIds)
    const labelled = idIn(labelIds)
    map.setFilter(CONTEXT, not(matched))
    map.setFilter(DOTS, ['all', matched, not(labelled)])
    map.setFilter(PINS, labelled)
    map.setFilter(PIN_LABELS, labelled)
  })

  $effect(() => {
    if (!map || !ready) return
    map.getSource<maplibregl.GeoJSONSource>(OUTLINE_SOURCE)?.setData(outlines ?? NO_OUTLINES)
  })

  $effect(() => {
    if (!map || !ready) return
    // A non-matching area never highlights on hover, but an open one keeps its selected style.
    const hovered = hoverId !== null && matchIds.has(hoverId) ? [hoverId] : []
    const active = idIn(selectedId === null ? hovered : [selectedId, ...hovered])
    map.setFilter(ACTIVE, active)
    map.setFilter(OUTLINE_FILL, active)
    map.setFilter(OUTLINE_LINE, active)
  })
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    position: absolute;
    inset: 0;
  }
</style>
