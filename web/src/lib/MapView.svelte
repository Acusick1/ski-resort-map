<script module lang="ts">
</script>

<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import type { Altitude } from './filters'
  import { landColour } from './land'
  import { addAreas, addLand, AREA_COLOUR, EMPTY, NONE, PISTE_ZOOM } from './mapLayers'
  import { DIFFICULTIES } from './format'
  import { TEAL, type Ranking } from './prototype/useCases'
  import {
    ACTIVE_FILLS,
    ACTIVE_NAMES,
    BORDER,
    BORDER_EDGE,
    DOTS,
    FILLS,
    HILLSHADE,
    LAND,
    NAMES,
    OUTLINE_SOURCE,
    PISTE_SOURCE,
    PISTES,
    SOURCE,
  } from './layers'
  import { MAX_PITCH, MIN_PITCH, PITCH, withCamera, withPitch, type Camera } from './mapHash'
  import { appearsAt, outlineBounds, type Bounds, type OutlineCollection } from './outlines'
  import { loadPistes, type PisteCollection } from './pistes'
  import { zoomOutForTilt } from './tiltedFit'
  import AreaTooltip from './AreaTooltip.svelte'
  import { scopeToView, type Obscured, type Scope, type ScreenRect } from './results'
  import { type AreaCollection } from './types'

  let {
    areas,
    outlines,
    matchIds,
    selectedId,
    hoverId,
    altitude,
    ranking,
    april,
    obscured,
    onselect,
    onhover,
    onview,
    onusermove,
  }: {
    areas: AreaCollection | null
    outlines: OutlineCollection | null
    matchIds: Set<string>
    selectedId: string | null
    hoverId: string | null
    altitude: Altitude
    ranking: Ranking
    // Whether to colour the pistes by April snow.
    april: boolean
    obscured: Obscured
    onselect: (id: string | null) => void
    onhover: (id: string | null) => void
    // Called once per map move with a function that keeps the areas in the unobscured view.
    onview: (scope: Scope) => void
    // Called when the user starts to move the map, as opposed to the app.
    onusermove: () => void
  } = $props()

  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href)

  type Expression = maplibregl.ExpressionSpecification

  // `match` looks ids up in a table, so large id sets stay cheap to filter on. Its labels must be unique.
  const idIn = (ids: Iterable<string>): Expression => {
    const list = [...new Set(ids)]
    return list.length === 0 ? NONE : ['match', ['get', 'id'], list, true, false]
  }

  // How far from an area a click or hover still counts, as the smallest are a few pixels wide.
  const MOUSE_REACH = 6
  const TOUCH_REACH = 14

  // How close together two clicks or taps are one double click: as MapLibre has it for taps.
  const DOUBLE_CLICK_MS = 500
  const DOUBLE_CLICK_PX = 30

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
  // The frame whose flight is under way, to redo if the padding or size changes before it lands.
  let flyingFrame: (() => void) | null = null
  // The same, for the moment after something ends the flight early.
  let cutShort: (() => void) | null = null
  // Where the mouse rests on the map, to check again once the map has moved under it.
  let mouse = $state.raw<maplibregl.Point | null>(null)
  // The area under the mouse.
  let pointedId = $state<string | null>(null)
  // Goes up once the map has come to rest or resized.
  let restVersion = $state(0)
  const areaById = $derived(new Map(areas?.features.map((f) => [f.properties.id, f.properties])))
  const pointed = $derived(
    pointedId === null || pointedId === selectedId ? undefined : areaById.get(pointedId),
  )
  // The matching areas, and the open one whether or not it matches.
  const shownIds = $derived(selectedId === null ? matchIds : new Set([...matchIds, selectedId]))
  const shapes = $derived(
    outlines?.features.map((f) => ({ ...f, bounds: outlineBounds(f.geometry) })) ?? [],
  )
  const appearsById = $derived(new Map(shapes.map((f) => [f.properties.id, appearsAt(f.bounds)])))

  // The areas whose pistes to draw, joined so that it changes only when they do.
  const pisteKey = $derived.by(() => {
    void restVersion
    if (!map || map.getZoom() < PISTE_ZOOM) return ''
    const m = map
    const rect = visibleRect()
    const inView = ([[w, s], [e, n]]: Bounds): boolean => {
      const corners = [m.project([w, s]), m.project([w, n]), m.project([e, s]), m.project([e, n])]
      const xs = corners.map((c) => c.x)
      const ys = corners.map((c) => c.y)
      return (
        Math.max(...xs) >= rect.left &&
        Math.min(...xs) <= rect.right &&
        Math.max(...ys) >= rect.top &&
        Math.min(...ys) <= rect.bottom
      )
    }
    return shapes
      .filter((f) => shownIds.has(f.properties.id) && inView(f.bounds))
      .map((f) => f.properties.id)
      .join('\n')
  })
  const pisteFile = (id: string): string => `${april ? 'april' : 'difficulty'}/${id}`
  let pistes = $state.raw<ReadonlyMap<string, PisteCollection>>(new Map())
  // The hash `keepView` wrote, for a hash change that is still to come.
  let keptHash: string | null = null

  const visibleRect = (): ScreenRect => {
    const { clientWidth: width, clientHeight: height } = container
    return { left: obscured.left, top: 0, right: width, bottom: height - obscured.bottom }
  }

  const mapPoint = (e: MouseEvent): maplibregl.Point => {
    const { left, top } = container.getBoundingClientRect()
    return new maplibregl.Point(e.clientX - left, e.clientY - top)
  }

  const emitView = (): void => {
    if (!map) return
    const m = map
    const rect = visibleRect()
    onview((features) => scopeToView(features, (c) => m.project(c), rect))
  }

  const replaceHash = (hash: string): void =>
    history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`)

  const completeHash = (): void => {
    const hash = withPitch(location.hash)
    if (hash !== location.hash) replaceHash(hash)
  }

  // Added before the map adds its own listener, so it can stop that one from moving the map.
  const onHashChange = (e: HashChangeEvent): void => {
    if (location.hash === keptHash) e.stopImmediatePropagation()
    else completeHash()
    keptHash = null
  }

  onMount(() => {
    completeHash()
    window.addEventListener('hashchange', onHashChange)
    const instance = new maplibregl.Map({
      container,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [10, 47],
      zoom: 4.5,
      pitch: PITCH,
      minPitch: MIN_PITCH,
      maxPitch: MAX_PITCH,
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
    instance.addControl(new maplibregl.NavigationControl(), 'top-right')

    // Not 'load', which also waits for every basemap tile in view.
    instance.once('style.load', () => {
      addLand(instance)
      addAreas(instance)
      styled = true
    })

    // What is drawn at the point, or else within reach of it.
    const areaAt = (point: maplibregl.Point): string | null => {
      if (!styled) return null
      const reach = byMouse ? MOUSE_REACH : TOUCH_REACH
      const zoom = instance.getZoom()
      // An area too small to see is on the map all the same.
      const visible = ({ layer, properties: { id } }: maplibregl.MapGeoJSONFeature): boolean =>
        layer.id !== FILLS || zoom > (appearsById.get(id as string) ?? 0)
      const hit = (at: maplibregl.Point | [maplibregl.PointLike, maplibregl.PointLike]): string | undefined =>
        instance
          .queryRenderedFeatures(at, { layers: [ACTIVE_NAMES, NAMES, ACTIVE_FILLS, FILLS, DOTS] })
          .find(visible)?.properties['id'] as string | undefined
      return (
        hit(point) ??
        hit([
          [point.x - reach, point.y - reach],
          [point.x + reach, point.y + reach],
        ]) ??
        null
      )
    }

    let hovered: string | null = null
    const setHover = (id: string | null): void => {
      instance.getCanvas().style.cursor = id === null ? '' : 'pointer'
      if (id === hovered) return
      hovered = id
      onhover(id)
    }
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
      mouse = mapPoint(e)
    }
    instance.getCanvasContainer().addEventListener('pointerdown', onPointer)
    instance.getCanvasContainer().addEventListener('pointermove', onPointer)
    const pointAt = (at: maplibregl.Point | null): void => {
      mouse = byMouse ? at : null
      const id = at && areaAt(at)
      setHover(id)
      // A tap also sends mouse events, but nothing then leaves the area.
      pointedId = byMouse ? id : null
    }
    instance.on('mousemove', (e) => pointAt(e.point))
    instance.on('mouseout', () => pointAt(null))
    // The first click of a double click on an area can move the map, or raise the sheet, from under the
    // second. So the second selects the first's area again, wherever that is by now. A first click that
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
      const id = repeated ? last.id : areaAt(point)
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
    // so what comes next on the map has nothing to do with the last area.
    const onPageClick = (e: MouseEvent): void => {
      if (instance.getCanvasContainer().contains(e.target as Node)) return
      const last = lastClick
      lastClick = null
      if (!last?.id || last.id !== selectedId || container.contains(e.target as Node)) return
      const point = mapPoint(e)
      if (!isNear(last, point) || !isSoonAfter(last, e.timeStamp)) return
      e.preventDefault()
      e.stopPropagation()
      onselect(last.id)
    }
    window.addEventListener('click', onPageClick, { capture: true })
    const onRest = (): void => {
      cutShort = flyingFrame
      queueMicrotask(() => (cutShort = null))
      flyingFrame = null
      restVersion++
      emitView()
      if (mouse) pointAt(mouse)
    }
    // An effect that moves the map can end an earlier move at once. Untracked, so what this reads
    // doesn't run that effect again, which would move the map for ever.
    instance.on('moveend', () => untrack(onRest))
    // At the end of a move the names can still be where they were drawn before it.
    instance.on('idle', () => {
      if (mouse) pointAt(mouse)
    })
    // Only a move the user makes carries the DOM event behind it. A lone notch of the wheel
    // doesn't, so the wheel is listened for as well.
    instance.on('movestart', (e) => {
      if (e.originalEvent) onusermove()
    })
    instance.on('wheel', () => onusermove())
    // Nor do the compass's moves, but only the user turns or tilts the map.
    instance.on('rotatestart', () => onusermove())
    instance.on('pitchstart', () => onusermove())
    // A resize changes the view without a move. A flight it finds under way goes on to where the old
    // size put the area, or has ended just before this.
    instance.on('resize', () =>
      untrack(() => {
        const frameAgain = cutShort ?? flyingFrame
        cutShort = null
        frameAgain?.()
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

  export function getView(): Camera | null {
    return map
      ? { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }
      : null
  }

  // Back and Forward bring back the hash their entry was left with, which would move the map there.
  // This gives the entry the current view instead.
  export function keepView(): void {
    const view = getView()
    if (!view) return
    keptHash = withCamera(location.hash, view)
    replaceHash(keptHash)
  }

  export function setView(view: Camera): void {
    map?.jumpTo({ ...view, padding: padding() })
  }

  type Target = { center: maplibregl.LngLatLike; zoom: number }

  const isAt = (m: maplibregl.Map, { center, zoom }: Target): boolean =>
    m.project(center).dist(m.project(m.getCenter())) < 1 && Math.abs(zoom - m.getZoom()) < 0.01

  const FRAME_PADDING = 40

  const fitOutline = (m: maplibregl.Map, bounds: Bounds): Target | null => {
    const fitted = m.cameraForBounds(bounds, { padding: FRAME_PADDING, maxZoom: 13, bearing: m.getBearing() })
    if (!fitted?.center || fitted.zoom === undefined) return null
    const [sw, ne] = bounds.map((c) => maplibregl.MercatorCoordinate.fromLngLat(c)) as [
      maplibregl.MercatorCoordinate,
      maplibregl.MercatorCoordinate,
    ]
    const world = 512 * 2 ** fitted.zoom
    const [across, down] = [(ne.x - sw.x) * world, (sw.y - ne.y) * world]
    const turn = (m.getBearing() * Math.PI) / 180
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
    const { left, right } = visibleRect()
    const zoomOut = zoomOutForTilt({
      box: { width: across * cos + down * sin, height: across * sin + down * cos },
      available: right - left - 2 * FRAME_PADDING,
      pitch: m.getPitch(),
      distance: container.clientHeight / 2 / Math.tan((m.getVerticalFieldOfView() * Math.PI) / 360),
    })
    return { center: fitted.center, zoom: fitted.zoom - zoomOut }
  }

  // Fits the outline, or without one centres the point, in the part the panel doesn't cover:
  // `cameraForBounds` padding adds to the map's padding. The map stays turned and tilted as it is.
  export function frame(bounds: Bounds | null, center: [number, number], animate: boolean): void {
    const run = (): void => {
      if (!map) return
      const options = animate ? {} : { duration: 0 }
      map.setPadding(padding())
      const target = (bounds && fitOutline(map, bounds)) ?? { center, zoom: Math.max(map.getZoom(), 10) }
      // MapLibre throws on a flight to where the map already is, so there it stays.
      if (map.isMoving() || !isAt(map, target)) map.flyTo({ ...target, ...options })
      if (map.isMoving()) flyingFrame = run
    }
    run()
  }

  $effect(() => {
    if (!map || !styled) return
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData(
      areas
        ? {
            ...areas,
            features: areas.features.map((f) => ({
              ...f,
              properties: {
                id: f.properties.id,
                name: f.properties.name,
                piste_km: f.properties.piste_km,
                rank: ranking.value(f.properties),
                colour: ranking.colour?.(f.properties) ?? '#ffb000',
              },
            })),
          }
        : EMPTY,
    )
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
    map.getSource<maplibregl.GeoJSONSource>(OUTLINE_SOURCE)?.setData({
      type: 'FeatureCollection',
      features: shapes.map(({ type, geometry, properties: { id } }) => ({
        type,
        geometry,
        properties: {
          id,
          appears_at: appearsById.get(id),
          colour: areaById.has(id) ? (ranking.colour?.(areaById.get(id)!) ?? '#ffb000') : '#ffb000',
        },
      })),
    })
  })

  $effect(() => {
    if (!map || !styled) return
    const shown = idIn(shownIds)
    map.setFilter(NAMES, shown)
    map.setFilter(FILLS, shown)
    map.setFilter(DOTS, shown)
  })

  $effect(() => {
    if (!map || !styled) return
    // A non-matching area is hidden, unless it is open.
    const active = idIn([selectedId, hoverId].filter((id) => id !== null && shownIds.has(id)) as string[])
    map.setFilter(ACTIVE_NAMES, active)
    map.setFilter(ACTIVE_FILLS, active)
  })

  $effect(() => {
    if (!map || !styled) return
    const open = idIn(selectedId === null ? [] : [selectedId])
    map.setFilter(BORDER_EDGE, open)
    map.setFilter(BORDER, open)
  })

  $effect(() => {
    if (!map || !styled) return
    const plain: Expression = ['interpolate', ['linear'], ['elevation'], 0, '#f1f3f4', 4000, '#fbfcfd']
    map.setPaintProperty(LAND, 'color-relief-color', ranking.colour ? plain : landColour(altitude))
    map.setPaintProperty(
      HILLSHADE,
      'hillshade-exaggeration',
      ranking.colour ? 0.15 : ['interpolate', ['linear'], ['zoom'], 5, 0.12, 10, 0.45],
    )
    const fill: Expression = ranking.colour ? ['get', 'colour'] : AREA_COLOUR
    map.setPaintProperty(FILLS, 'fill-color', fill)
    map.setPaintProperty(ACTIVE_FILLS, 'fill-color', fill)
    map.setPaintProperty(BORDER, 'line-color', fill)
    map.setPaintProperty(
      PISTES,
      'line-color',
      (april
        ? ['match', ['coalesce', ['get', 'april'], -1], ...TEAL.flatMap((c, i) => [i, c]), '#9aa3ad']
        : ['match', ['coalesce', ['get', 'difficulty'], ''], ...DIFFICULTIES.flatMap((d) => [d.key, d.colour]), '#7a8290']) as unknown as Expression,
    )
  })

  $effect(() => {
    for (const id of pisteKey.split('\n')) {
      const key = pisteFile(id)
      if (id === '' || untrack(() => pistes.has(key))) continue
      void loadPistes(id, april ? 'prototype-april' : 'pistes').then((data) => {
        if (data && !pistes.has(key)) pistes = new Map(pistes).set(key, data)
      })
    }
  })

  $effect(() => {
    if (!map || !styled) return
    const features = pisteKey.split('\n').flatMap((id) => pistes.get(pisteFile(id))?.features ?? [])
    map.getSource<maplibregl.GeoJSONSource>(PISTE_SOURCE)?.setData({ type: 'FeatureCollection', features })
  })
</script>

<div class="map" bind:this={container}></div>
{#if mouse && pointed}<AreaTooltip fact={ranking.fact(pointed)} area={pointed} at={mouse} visible={visibleRect()} />{/if}

<style>
  .map {
    position: absolute;
    inset: 0;
  }
</style>
