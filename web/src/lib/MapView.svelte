<script lang="ts">
  import { onMount } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import { ACTIVE, CONTEXT, DOTS, INTERACTIVE, PIN_LABELS, PINS, SOURCE } from './layers'
  import { scopeToView, type Obscured, type Scope } from './results'
  import { UNNAMED, type AreaCollection } from './types'

  let {
    areas,
    matchIds,
    labelIds,
    selectedId,
    hoverId,
    obscured,
    onselect,
    onhover,
    onview,
  }: {
    areas: AreaCollection | null
    matchIds: Set<string>
    labelIds: Set<string>
    selectedId: string | null
    hoverId: string | null
    obscured: Obscured
    onselect: (id: string | null) => void
    onhover: (id: string | null) => void
    // Called once per map move with a function that keeps the areas in the unobscured view.
    onview: (scope: Scope) => void
  } = $props()

  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href)

  const EMPTY: AreaCollection = { type: 'FeatureCollection', features: [] }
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

  let container: HTMLDivElement
  let map: maplibregl.Map | undefined = $state()
  let ready = $state(false)

  const emitView = (): void => {
    if (!map) return
    const m = map
    const { clientWidth: width, clientHeight: height } = container
    const rect = { left: obscured.left, top: 0, right: width, bottom: height - obscured.bottom }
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

    instance.on('load', () => {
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
      instance.on('moveend', emitView)
      instance.on('resize', emitView)

      ready = true
      emitView()
    })

    if (import.meta.env.VITE_E2E) {
      ;(window as unknown as { __map: maplibregl.Map }).__map = instance
    }
    map = instance
    return () => instance.remove()
  })

  export function flyTo(center: [number, number]): void {
    map?.flyTo({ center, zoom: Math.max(map.getZoom(), 10) })
  }

  $effect(() => {
    if (!map || !ready) return
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData(areas ?? EMPTY)
  })

  // Keep the map's centre in the part the panel doesn't cover. The padding change is a move,
  // so its moveend updates the view.
  $effect(() => {
    if (!map || !ready) return
    map.setPadding({ left: obscured.left, bottom: obscured.bottom, top: 0, right: 0 })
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
    // Non-matching areas never highlight, even when selected before a filter excluded them.
    const active = [selectedId, hoverId].filter((id): id is string => id !== null && matchIds.has(id))
    map.setFilter(ACTIVE, idIn(active))
  })
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    position: absolute;
    inset: 0;
  }
</style>
