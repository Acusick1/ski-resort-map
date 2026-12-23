<script module lang="ts">
  import type { LngLatLike } from 'maplibre-gl'

  export type View = { center: LngLatLike; zoom: number }
</script>

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import {
    ACTIVE,
    CONTEXT,
    DOTS,
    INTERACTIVE,
    LABEL_SOURCE,
    OUTLINE_FILL,
    OUTLINE_LINE,
    OUTLINE_SOURCE,
    PIN_LABELS,
    PINS,
    SOURCE,
  } from './layers'
  import type { Bounds, OutlineCollection } from './outlines'
  import PinTooltip from './PinTooltip.svelte'
  import { scopeToView, type Obscured, type Scope, type ScreenRect } from './results'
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
    // Called when the user starts to move the map, as opposed to the app.
    onusermove: () => void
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
    top: 0,
    right: 0,
  })

  let container: HTMLDivElement
  let map: maplibregl.Map | undefined = $state()
  // Whether the style has loaded and the app's layers are on it. Until then the map draws nothing,
  // but it still moves and projects.
  let styled = $state(false)
  // The frame whose flight is under way, to redo if the padding changes before it lands.
  let flyingFrame: (() => void) | null = null
  // A point to bring into view once the move under way ends.
  let pendingReveal: [number, number] | null = null
  // Where a reveal's pan under way ends.
  let revealing: [number, number] | null = null
  // The area whose pin the mouse is over, matching or not.
  let pointedId = $state<string | null>(null)
  // Goes up as the map moves or resizes, so the tooltip is placed again.
  let viewVersion = $state(0)
  const pointed = $derived(
    pointedId === null || pointedId === selectedId
      ? undefined
      : areas?.features.find((f) => f.properties.id === pointedId),
  )
  const tooltip = $derived.by(() => {
    void viewVersion
    if (!map || !pointed) return null
    const pin = map.project(pointed.geometry.coordinates as [number, number])
    return { area: pointed.properties, pin, visible: visibleRect() }
  })
  // The hash `keepView` wrote, for a hash change that is still to come.
  let keptHash: string | null = null

  const visibleRect = (): ScreenRect => {
    const { clientWidth: width, clientHeight: height } = container
    return { left: obscured.left, top: 0, right: width, bottom: height - obscured.bottom }
  }

  const emitView = (): void => {
    if (!map) return
    const m = map
    const rect = visibleRect()
    onview((features) => scopeToView(features, (c) => m.project(c), rect))
  }

  // Added before the map adds its own listener, so it can stop that one from moving the map.
  const onHashChange = (e: HashChangeEvent): void => {
    if (location.hash === keptHash) e.stopImmediatePropagation()
    keptHash = null
  }

  onMount(() => {
    window.addEventListener('hashchange', onHashChange)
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
          'Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> ' +
          '(<a href="https://github.com/Acusick1/ski-resort-map#dataset" target="_blank" rel="noopener">ODbL</a>), including glacier outlines',
      }),
    )
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

    // Not 'load', which also waits for every basemap tile in view.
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
      instance.addSource(LABEL_SOURCE, { type: 'geojson', data: EMPTY })
      instance.addLayer({
        id: PIN_LABELS,
        type: 'symbol',
        source: LABEL_SOURCE,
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
      styled = true
    })

    const hitId = (point: maplibregl.Point, layers = INTERACTIVE): string | null => {
      if (!styled) return null
      const [hit] = instance.queryRenderedFeatures(point, { layers })
      return hit ? (hit.properties['id'] as string) : null
    }

    let hovered: string | null = null
    const setHover = (id: string | null): void => {
      instance.getCanvas().style.cursor = id === null ? '' : 'pointer'
      if (id === hovered) return
      hovered = id
      onhover(id)
    }
    // Where the mouse rests on the map, to check again once the map has moved under it.
    let mouse: maplibregl.Point | null = null
    // Whether the mouse, rather than a finger or a stylus, last acted on the map.
    let byMouse = false
    // Pointer events come before the mouse events of the same tap, and unlike the map's own
    // mousemove they also come during a drag.
    const onPointer = (e: PointerEvent): void => {
      byMouse = e.pointerType === 'mouse'
      if (!byMouse) {
        mouse = pointedId = null
        return
      }
      const { left, top } = container.getBoundingClientRect()
      mouse = new maplibregl.Point(e.clientX - left, e.clientY - top)
    }
    instance.getCanvasContainer().addEventListener('pointerdown', onPointer)
    instance.getCanvasContainer().addEventListener('pointermove', onPointer)
    const pointAt = (at: maplibregl.Point | null): void => {
      mouse = byMouse ? at : null
      const id = at && hitId(at)
      setHover(id)
      // A tap also sends mouse events, but nothing then leaves the pin.
      pointedId = at && byMouse ? (id ?? hitId(at, [CONTEXT])) : null
    }
    instance.on('mousemove', (e) => pointAt(e.point))
    instance.on('mouseout', () => pointAt(null))
    instance.on('move', () => viewVersion++)
    instance.on('click', (e) => onselect(hitId(e.point)))
    // A resize changes the view without a move.
    instance.on('moveend', () => {
      flyingFrame = null
      revealing = null
      emitView()
      if (mouse) pointAt(mouse)
      const point = pendingReveal
      // After a tick, so the app sees the map at rest first.
      if (point) {
        void tick().then(() => {
          if (pendingReveal !== point) return
          pendingReveal = null
          reveal(point)
        })
      }
    })
    const userMoved = (): void => {
      pendingReveal = null
      revealing = null
      onusermove()
    }
    // Only a move the user makes carries the DOM event behind it. A lone notch of the wheel
    // doesn't, so the wheel is listened for as well.
    instance.on('movestart', (e) => {
      if (e.originalEvent) userMoved()
    })
    instance.on('wheel', userMoved)
    instance.on('resize', () => {
      viewVersion++
      emitView()
    })

    if (import.meta.env.VITE_E2E) {
      ;(window as unknown as { __map: maplibregl.Map }).__map = instance
    }
    map = instance
    emitView()
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      instance.remove()
    }
  })

  export function isMoving(): boolean {
    return map?.isMoving() ?? false
  }

  // During a reveal's pan, the view it ends on.
  export function getView(): View | null {
    return map ? { center: revealing ?? map.getCenter(), zoom: map.getZoom() } : null
  }

  // Back and Forward bring back the hash their entry was left with, which would move the map there.
  // This gives the entry the current view instead.
  export function keepView(): void {
    if (!map) return
    const { lng, lat } = map.getCenter()
    const params = new URLSearchParams(location.hash.slice(1))
    params.set('map', [map.getZoom().toFixed(2), lat.toFixed(5), lng.toFixed(5)].join('/'))
    keptHash = `#${decodeURIComponent(params.toString())}`
    history.replaceState(history.state, '', `${location.pathname}${location.search}${keptHash}`)
  }

  // Pans to the point, only if it is off screen or under the panel.
  export function reveal(point: [number, number]): void {
    if (!map) return
    if (map.isMoving()) {
      pendingReveal = point
      return
    }
    const { x, y } = map.project(point)
    const r = visibleRect()
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return
    map.easeTo({ center: point })
    if (map.isMoving()) revealing = point
  }

  export function setView(view: View): void {
    pendingReveal = null
    map?.jumpTo({ ...view, padding: padding() })
  }

  // Fits the outline, or without one centres the point, in the part the panel doesn't cover:
  // `fitBounds` padding adds to the map's padding.
  export function frame(bounds: Bounds | null, center: [number, number], animate: boolean): void {
    pendingReveal = null
    const run = (): void => {
      if (!map) return
      const duration = animate ? undefined : 0
      map.setPadding(padding())
      if (bounds) map.fitBounds(bounds, { padding: 40, maxZoom: 13, duration })
      else map.flyTo({ center, zoom: Math.max(map.getZoom(), 10), duration })
      if (map.isMoving()) flyingFrame = run
    }
    run()
  }

  $effect(() => {
    if (!map || !styled) return
    for (const source of [SOURCE, LABEL_SOURCE]) {
      map.getSource<maplibregl.GeoJSONSource>(source)?.setData(areas ?? EMPTY)
    }
  })

  // Keep the map's centre in the part the panel doesn't cover. The padding change is a move,
  // so its moveend updates the view. It eases once there is something to see.
  $effect(() => {
    if (!map) return
    const next = padding()
    const now = map.getPadding()
    // `frame` may already have set it, and easing then would cut its flight short.
    if (now.left === next.left && now.bottom === next.bottom) return
    if (flyingFrame) flyingFrame()
    else if (!untrack(() => styled)) map.setPadding(next)
    else map.easeTo({ padding: next, duration: 200 })
  })

  $effect(() => {
    if (!map || !styled) return
    const matched = idIn(matchIds)
    const labelled = idIn(labelIds)
    map.setFilter(CONTEXT, not(matched))
    map.setFilter(DOTS, ['all', matched, not(labelled)])
    map.setFilter(PINS, labelled)
    map.setFilter(PIN_LABELS, labelled)
  })

  $effect(() => {
    if (!map || !styled) return
    map.getSource<maplibregl.GeoJSONSource>(OUTLINE_SOURCE)?.setData(outlines ?? NO_OUTLINES)
  })

  $effect(() => {
    if (!map || !styled) return
    // A non-matching area never highlights on hover, but an open one keeps its selected style.
    const hovered = hoverId !== null && matchIds.has(hoverId) ? [hoverId] : []
    const active = idIn(selectedId === null ? hovered : [selectedId, ...hovered])
    map.setFilter(ACTIVE, active)
    map.setFilter(OUTLINE_FILL, active)
    map.setFilter(OUTLINE_LINE, active)
  })
</script>

<div class="map" bind:this={container}></div>
{#if tooltip}<PinTooltip {...tooltip} />{/if}

<style>
  .map {
    position: absolute;
    inset: 0;
  }
</style>
