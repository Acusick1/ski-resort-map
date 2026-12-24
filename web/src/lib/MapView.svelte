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
    LABEL_SOURCE,
    OUTLINE_FILL,
    OUTLINE_LINE,
    OUTLINE_SOURCE,
    PIN_GUARDS,
    PIN_LABELS,
    PINS,
    SOURCE,
  } from './layers'
  import type { Bounds, OutlineCollection } from './outlines'
  import {
    layoutPins,
    NAME_LINE_HEIGHT,
    NAME_SIZE,
    PIN_SCALE,
    pickPin,
    pinRadius,
    type PinArea,
  } from './pins'
  import PinTooltip from './PinTooltip.svelte'
  import { scopeToView, type Obscured, type Scope, type ScreenRect } from './results'
  import { UNNAMED, type AreaCollection, type AreaFeature } from './types'

  let {
    areas,
    outlines,
    matchIds,
    selectedId,
    hoverId,
    obscured,
    onselect,
    onhover,
    onview,
    onusermove,
    onready,
    onlayout,
  }: {
    areas: AreaCollection | null
    outlines: OutlineCollection | null
    matchIds: Set<string>
    selectedId: string | null
    hoverId: string | null
    obscured: Obscured
    onselect: (id: string | null) => void
    onhover: (id: string | null) => void
    // Called once per map move with a function that keeps the areas in the unobscured view.
    onview: (scope: Scope) => void
    // Called when the user starts to move the map, as opposed to the app.
    onusermove: () => void
    // PROTOTYPE
    onready: (map: maplibregl.Map) => void
    onlayout: (shown: Set<string>) => void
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

  // `pinRadius` for the map to work out as it zooms, over `per`.
  const pinRadiusByZoom = (per = 1): maplibregl.ExpressionSpecification => {
    const [first, ...rest] = PIN_SCALE.map(
      ([zoom, factor]) =>
        [zoom, ['*', ['sqrt', ['get', 'piste_km']], factor / per]] as [number, maplibregl.ExpressionSpecification],
    )
    return ['interpolate', ['linear'], ['zoom'], ...first!, ...rest.flat()]
  }

  // How far from a pin a click or hover still counts, as the smallest are a few pixels wide.
  const MOUSE_REACH = 6
  const TOUCH_REACH = 14

  // The side of the invisible square that guards a pin of radius `GUARD / 2`.
  const GUARD = 20

  // How close together two clicks or taps are one double click: as MapLibre has it for taps.
  const DOUBLE_CLICK_MS = 500
  const DOUBLE_CLICK_PX = 30

  const NAME_PLACES = {
    below: { anchor: 'top', offset: [0, 1] },
    above: { anchor: 'bottom', offset: [0, -1] },
    right: { anchor: 'left', offset: [1, 0] },
    left: { anchor: 'right', offset: [-1, 0] },
  }

  const pen = document.createElement('canvas').getContext('2d')
  // Close to the map's own font, which the page can't measure. The fallbacks are wider.
  if (pen) pen.font = `bold ${NAME_SIZE}px "Noto Sans", "Open Sans", Verdana, sans-serif`
  const measure = (text: string): number => pen?.measureText(text).width ?? text.length * NAME_SIZE * 0.6

  const lngLat = (f: AreaFeature): [number, number] => f.geometry.coordinates as [number, number]
  // Where an area is on screen, on the copy of the world nearest a longitude. Zoomed right out, the
  // map repeats the world.
  const projectNear = (m: maplibregl.Map, f: AreaFeature, near: number): maplibregl.Point => {
    const [lng, lat] = lngLat(f)
    return m.project([lng + 360 * Math.round((near - lng) / 360), lat])
  }
  const pinArea = (f: AreaFeature): PinArea => ({
    id: f.properties.id,
    name: f.properties.name ?? UNNAMED,
    piste_km: f.properties.piste_km,
    lngLat: lngLat(f),
  })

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
  let pointedLng = $state(0)
  // Goes up as the map moves or resizes, so the tooltip is placed again.
  let viewVersion = $state(0)
  // Goes up once the map has come to rest or resized, so the pins are laid out again.
  let restVersion = $state(0)
  const featureById = $derived(new Map(areas?.features.map((f) => [f.properties.id, f])))
  const matching = $derived(
    areas?.features.filter((f) => matchIds.has(f.properties.id)).map(pinArea) ?? [],
  )
  const layout = $derived.by(() => {
    void restVersion
    if (!map) return null
    const m = map
    const open = selectedId === null ? undefined : featureById.get(selectedId)
    return layoutPins(matching, {
      zoom: m.getZoom(),
      open: open ? pinArea(open) : null,
      project: (at) => m.project(at),
      visible: visibleRect(),
      measure,
    })
  })
  const pointed = $derived(
    pointedId === null || pointedId === selectedId
      ? undefined
      : featureById.get(pointedId),
  )
  const tooltip = $derived.by(() => {
    void viewVersion
    if (!map || !pointed) return null
    const { x, y } = projectNear(map, pointed, pointedLng)
    // Grey dots grow to 4 px.
    const radius = matchIds.has(pointed.properties.id)
      ? pinRadius(pointed.properties.piste_km, map.getZoom())
      : 4
    return { area: pointed.properties, pin: { x, y, radius }, visible: visibleRect() }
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
      maxPitch: 78, // PROTOTYPE: a hash with a steeper pitch is ignored
    })
    instance.addControl(
      new maplibregl.AttributionControl({
        customAttribution:
          '<a href="https://openskimap.org" target="_blank" rel="noopener">OpenSkiMap</a> · ' +
          'Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> ' +
          '(<a href="https://github.com/Acusick1/ski-resort-map#dataset" target="_blank" rel="noopener">ODbL</a>), including glacier outlines',
      }),
    )
    instance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')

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
        id: PINS,
        type: 'circle',
        source: SOURCE,
        filter: NONE,
        // Larger areas draw on top.
        layout: { 'circle-sort-key': ['get', 'piste_km'] },
        paint: {
          'circle-color': '#e8472f',
          'circle-radius': pinRadiusByZoom(),
          // The same size all over a tilted map, so sizes still compare.
          'circle-pitch-scale': 'viewport',
          'circle-stroke-width': 1.25,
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
          'circle-radius': pinRadiusByZoom(),
          'circle-pitch-scale': 'viewport',
          'circle-stroke-width': 3,
          'circle-stroke-color': '#1b2430',
        },
      })
      instance.addSource(LABEL_SOURCE, { type: 'geojson', data: EMPTY })
      instance.addImage(PIN_GUARDS, {
        width: GUARD,
        height: GUARD,
        data: new Uint8Array(GUARD * GUARD * 4),
      })
      instance.addLayer({
        id: PIN_GUARDS,
        type: 'symbol',
        source: LABEL_SOURCE,
        filter: ['!', ['has', 'text']],
        layout: {
          'icon-image': PIN_GUARDS,
          'icon-size': pinRadiusByZoom(GUARD / 2),
          'icon-allow-overlap': true,
          'icon-padding': 0,
        },
      })
      // `layoutPins` has already placed these clear of each other and the large pins, for the view the
      // map came to rest in. On top, so the basemap's names give way.
      instance.addLayer({
        id: PIN_LABELS,
        type: 'symbol',
        source: LABEL_SOURCE,
        filter: ['has', 'text'],
        layout: {
          'text-field': ['get', 'text'],
          'text-font': ['Noto Sans Bold'],
          'text-size': NAME_SIZE,
          'text-line-height': NAME_LINE_HEIGHT,
          // Wide enough to leave the line breaks to `layoutPins`.
          'text-max-width': 100,
          'text-anchor': ['get', 'anchor'],
          'text-offset': ['get', 'offset'],
          'text-justify': 'auto',
          // While zooming out they close in on each other, and the later ones give way.
          'symbol-sort-key': ['get', 'order'],
          'text-padding': 0,
        },
        paint: {
          'text-color': '#1b2430',
          'text-halo-color': '#fff',
          'text-halo-width': 2,
        },
      })
      styled = true
      onready(instance) // PROTOTYPE
    })

    const pinAt = (point: maplibregl.Point): string | null => {
      if (!styled || !layout) return null
      const zoom = instance.getZoom()
      const { lng: near } = instance.unproject(point)
      const pins = [...layout.shown].flatMap((id) => {
        const f = featureById.get(id)
        if (!f) return []
        const { x, y } = projectNear(instance, f, near)
        return [{ id, x, y, radius: pinRadius(f.properties.piste_km, zoom) }]
      })
      return pickPin(pins, point, byMouse ? MOUSE_REACH : TOUCH_REACH)
    }
    const greyDotAt = (point: maplibregl.Point): string | null => {
      if (!styled) return null
      const [hit] = instance.queryRenderedFeatures(point, { layers: [CONTEXT] })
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
      const id = at && pinAt(at)
      setHover(id)
      // A tap also sends mouse events, but nothing then leaves the pin.
      if (at) pointedLng = instance.unproject(at).lng
      pointedId = at && byMouse ? (id ?? greyDotAt(at)) : null
    }
    instance.on('mousemove', (e) => pointAt(e.point))
    instance.on('mouseout', () => pointAt(null))
    // An effect that moves the map can end an earlier move at once. Untracked, so what these read
    // doesn't run that effect again, which would move the map for ever.
    instance.on('move', () => untrack(() => viewVersion++))
    // The first click of a double click on a pin can move the map, or raise the sheet, from under the
    // second. So the second selects the first's pin again, wherever that is by now. A first click that
    // closed an area can move the map too, and then the second selects nothing.
    type Click = { id: string | null; point: maplibregl.Point; lngLat: maplibregl.LngLat; time: number }
    let lastClick: Click | null = null
    const isSoonAfter = (last: Click, time: number): boolean => time - last.time < DOUBLE_CLICK_MS
    const isNear = (last: Click, point: maplibregl.Point): boolean => last.point.dist(point) < DOUBLE_CLICK_PX
    const mapMovedSince = (last: Click): boolean => instance.project(last.lngLat).dist(last.point) >= 1
    instance.on('click', ({ point, lngLat, originalEvent: { detail, timeStamp: time } }) => {
      const last = lastClick
      const second = last !== null && isNear(last, point) && (detail > 1 || isSoonAfter(last, time))
      const repeated = second && (last.id !== null || mapMovedSince(last))
      const id = repeated ? last.id : pinAt(point)
      lastClick = id === null && selectedId === null ? null : { id, point, lngLat, time }
      if (repeated && id === null) return
      // Off until the dblclick that may follow this click has passed. It also makes the map forget
      // this tap, so another soon after isn't a double tap that zooms it. Preventing the dblclick
      // instead would stop the flight the click started.
      if (id !== null) {
        instance.doubleClickZoom.disable()
        setTimeout(() => instance.doubleClickZoom.enable())
      }
      onselect(id)
    })
    // The second click when the sheet has risen under it. Any other click off the map ends the pair,
    // so what comes next on the map has nothing to do with the last pin.
    const onPageClick = (e: MouseEvent): void => {
      if (instance.getCanvasContainer().contains(e.target as Node)) return
      const last = lastClick
      lastClick = null
      if (!last?.id || last.id !== selectedId || container.contains(e.target as Node)) return
      const { left, top } = container.getBoundingClientRect()
      const point = new maplibregl.Point(e.clientX - left, e.clientY - top)
      if (!isNear(last, point) || !isSoonAfter(last, e.timeStamp)) return
      e.preventDefault()
      e.stopPropagation()
      onselect(last.id)
    }
    window.addEventListener('click', onPageClick, { capture: true })
    const onRest = (): void => {
      flyingFrame = null
      revealing = null
      restVersion++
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
    }
    instance.on('moveend', () => untrack(onRest))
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
    // A resize changes the view without a move.
    instance.on('resize', () =>
      untrack(() => {
        viewVersion++
        restVersion++
        emitView()
      }),
    )

    if (import.meta.env.VITE_E2E) {
      ;(window as unknown as { __map: maplibregl.Map }).__map = instance
    }
    map = instance
    emitView()
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('click', onPageClick, { capture: true })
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

  type Target = { center: maplibregl.LngLatLike; zoom: number; bearing: number }

  const isAt = (m: maplibregl.Map, { center, zoom }: Target): boolean =>
    m.project(center).dist(m.project(m.getCenter())) < 1 && Math.abs(zoom - m.getZoom()) < 0.01

  // Fits the outline, or without one centres the point, in the part the panel doesn't cover:
  // `cameraForBounds` padding adds to the map's padding.
  export function frame(bounds: Bounds | null, center: [number, number], animate: boolean): void {
    pendingReveal = null
    const run = (): void => {
      if (!map) return
      const options = animate ? {} : { duration: 0 }
      map.setPadding(padding())
      const fitted = bounds && map.cameraForBounds(bounds, { padding: 40, maxZoom: 13 })
      const target: Target = {
        center: fitted?.center ?? center,
        zoom: fitted?.zoom ?? Math.max(map.getZoom(), 10),
        // The fit is for a map with north up.
        bearing: fitted ? 0 : map.getBearing(),
      }
      // MapLibre throws on a flight to where the map already is, so there it only turns.
      if (map.isMoving() || !isAt(map, target)) map.flyTo({ ...target, ...options })
      else if (map.getBearing() !== target.bearing) map.rotateTo(target.bearing, options)
      if (map.isMoving()) flyingFrame = run
    }
    run()
  }

  $effect(() => {
    if (!map || !styled) return
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData(areas ?? EMPTY)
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
    map.setFilter(CONTEXT, not(idIn(matchIds)))
    map.setFilter(PINS, idIn(layout?.shown ?? []))
    const shown = layout?.shown
    if (shown) untrack(() => onlayout(shown)) // PROTOTYPE
  })

  $effect(() => {
    if (!map || !styled || !layout) return
    const at = (id: string, properties: object): GeoJSON.Feature[] => {
      const f = featureById.get(id)
      return f ? [{ type: 'Feature', geometry: f.geometry, properties }] : []
    }
    const guards = [...layout.large].flatMap((id) =>
      at(id, { id, piste_km: featureById.get(id)?.properties.piste_km }),
    )
    const names = layout.names.flatMap(({ id, text, side, gap }, order) => {
      const { anchor, offset } = NAME_PLACES[side]
      return at(id, { id, text, order, anchor, offset: offset.map((o) => (o * gap) / NAME_SIZE) })
    })
    map
      .getSource<maplibregl.GeoJSONSource>(LABEL_SOURCE)
      ?.setData({ type: 'FeatureCollection', features: [...guards, ...names] })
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
