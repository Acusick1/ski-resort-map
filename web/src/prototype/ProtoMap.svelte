<script lang="ts">
  // PROTOTYPE — throwaway map: sized unclustered pins, colour = match state only.
  import { onMount } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import type { ProtoArea } from './protoData'

  let {
    areas,
    matchIds,
    labelIds,
    selectedId,
    hoverId,
    padding,
    onselect,
    onhover,
    onbounds,
  }: {
    areas: ProtoArea[]
    matchIds: Set<string>
    labelIds: Set<string>
    selectedId: string | null
    hoverId: string | null
    padding: { left: number; right: number; bottom: number; top: number }
    onselect: (id: string | null) => void
    onhover: (id: string | null) => void
    onbounds: (b: maplibregl.LngLatBounds) => void
  } = $props()

  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href)

  const ACCENT = '#1d5fd1'
  const TIER: maplibregl.ExpressionSpecification = ['case', ['get', 'label'], 1, ['get', 'match'], 0.45, 0.3]
  // Zoom must be the outermost expression, so the tier scale multiplies inside each zoom stop.
  const radius = (extra = 0, tier: maplibregl.ExpressionSpecification | number = TIER): maplibregl.ExpressionSpecification => [
    'interpolate', ['linear'], ['zoom'],
    4, ['+', extra, ['*', tier, ['interpolate', ['linear'], ['get', 'piste_km'], 5, 3, 100, 5, 500, 10]]],
    10, ['+', extra, ['*', tier, ['interpolate', ['linear'], ['get', 'piste_km'], 5, 7, 100, 12, 500, 22]]],
  ]

  let container: HTMLDivElement
  let map: maplibregl.Map | undefined = $state()
  let ready = $state(false)

  const points = $derived<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: areas.map((a) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [a.lng, a.lat] },
      properties: { id: a.id, name: a.name ?? 'Unnamed', piste_km: a.piste_km, match: matchIds.has(a.id), label: labelIds.has(a.id) },
    })),
  })

  onMount(() => {
    const m = new maplibregl.Map({
      container,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [10, 46.5],
      zoom: 5,
      attributionControl: false,
      hash: 'map',
    })
    m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'OpenSkiMap · © OpenStreetMap contributors' }))
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

    m.on('load', () => {
      m.addSource('pts', { type: 'geojson', data: points })
      m.addSource('outline', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'outline-fill', type: 'fill', source: 'outline', paint: { 'fill-color': ACCENT, 'fill-opacity': 0.12 } })
      m.addLayer({ id: 'outline-line', type: 'line', source: 'outline', paint: { 'line-color': ACCENT, 'line-width': 2, 'line-dasharray': [2, 1] } })
      m.addLayer({
        id: 'pins',
        type: 'circle',
        source: 'pts',
        layout: { 'circle-sort-key': ['+', ['case', ['get', 'label'], 2000, ['get', 'match'], 1000, 0], ['get', 'piste_km']] },
        paint: {
          // Tier 1: labelled top matches (sized by piste km). Tier 2: other matches as small dots.
          // Tier 3: non-matches as faint grey context.
          'circle-color': ['case', ['get', 'match'], ACCENT, '#9aa4ae'],
          'circle-opacity': ['case', ['get', 'label'], 1, ['get', 'match'], 0.75, 0.3],
          'circle-radius': radius(),
          'circle-stroke-width': ['case', ['get', 'label'], 2, 0],
          'circle-stroke-color': '#fff',
        },
      })
      m.addLayer({
        id: 'pins-active',
        type: 'circle',
        source: 'pts',
        filter: ['boolean', false],
        paint: { 'circle-color': '#f08c00', 'circle-radius': radius(3, 1), 'circle-stroke-width': 3, 'circle-stroke-color': '#1b2430' },
      })
      m.addLayer({
        id: 'labels',
        type: 'symbol',
        source: 'pts',
        // Only the top matches in view get a name, like price-tag pins vs dots.
        filter: ['get', 'label'],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['get', 'piste_km'], 10, 11, 300, 14],
          'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
          'text-radial-offset': 1.1,
          'text-allow-overlap': false,
          'text-max-width': 12,
          'symbol-sort-key': ['-', 0, ['get', 'piste_km']],
        },
        paint: { 'text-color': '#1b2430', 'text-halo-color': '#fff', 'text-halo-width': 2 },
      })

      m.on('mousemove', 'pins', (e) => {
        m.getCanvas().style.cursor = 'pointer'
        onhover((e.features?.[0]?.properties?.id as string) ?? null)
      })
      m.on('mouseleave', 'pins', () => {
        m.getCanvas().style.cursor = ''
        onhover(null)
      })
      m.on('click', (e) => {
        const [hit] = m.queryRenderedFeatures(e.point, { layers: ['pins'] })
        onselect(hit ? (hit.properties.id as string) : null)
      })
      m.on('moveend', emitBounds)
      emitBounds()
      ready = true
    })
    map = m
    return () => m.remove()
  })

  // "In map view" means the part of the map not hidden behind the panel or sheet.
  function emitBounds(): void {
    if (!map) return
    const { width, height } = map.getCanvas().getBoundingClientRect()
    const sw = map.unproject([padding.left, height - padding.bottom])
    const ne = map.unproject([width - padding.right, padding.top])
    onbounds(new maplibregl.LngLatBounds(sw, ne))
  }

  $effect(() => {
    void padding.bottom
    if (ready) emitBounds()
  })

  // Remember the camera before opening an area so "Back to results" returns to the same list.
  let saved: { center: maplibregl.LngLat; zoom: number } | null = null
  export function saveView(): void {
    if (map) saved = { center: map.getCenter(), zoom: map.getZoom() }
  }
  export function restoreView(): void {
    if (map && saved) map.easeTo({ ...saved, duration: 700 })
    saved = null
  }

  export function focus(a: ProtoArea): void {
    if (!map) return
    const xs = a.outline.coordinates[0].map((c) => c[0])
    const ys = a.outline.coordinates[0].map((c) => c[1])
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { left: padding.left + 40, right: padding.right + 40, top: padding.top + 40, bottom: padding.bottom + 40 }, maxZoom: 11.5, duration: 900 })
  }

  $effect(() => {
    if (ready) map?.getSource<maplibregl.GeoJSONSource>('pts')?.setData(points)
  })

  $effect(() => {
    if (!ready || !map) return
    const ids = [selectedId, hoverId].filter((x): x is string => x !== null)
    map.setFilter('pins-active', ids.length ? ['in', ['get', 'id'], ['literal', ids]] : ['boolean', false])
    const shown = areas.filter((a) => ids.includes(a.id))
    map.getSource<maplibregl.GeoJSONSource>('outline')?.setData({
      type: 'FeatureCollection',
      features: shown.map((a) => ({ type: 'Feature', geometry: a.outline, properties: {} })),
    })
  })
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    position: absolute;
    inset: 0;
  }
</style>
