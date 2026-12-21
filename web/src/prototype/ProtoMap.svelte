<script lang="ts">
  // PROTOTYPE — throwaway map: sized unclustered pins, colour = match state only.
  import { onMount } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import type { ProtoArea } from './protoData'

  let {
    areas,
    matchIds,
    selectedId,
    hoverId,
    padding,
    onselect,
    onhover,
    onbounds,
  }: {
    areas: ProtoArea[]
    matchIds: Set<string>
    selectedId: string | null
    hoverId: string | null
    padding: { left: number; right: number; bottom: number; top: number }
    onselect: (id: string | null) => void
    onhover: (id: string | null) => void
    onbounds: (b: maplibregl.LngLatBounds) => void
  } = $props()

  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href)

  const ACCENT = '#1d5fd1'
  const radius = (scale: number, extra = 0): maplibregl.ExpressionSpecification => [
    'interpolate', ['linear'], ['zoom'],
    4, ['interpolate', ['linear'], ['get', 'piste_km'], 5, 2 * scale + extra, 100, 5 * scale + extra, 500, 10 * scale + extra],
    10, ['interpolate', ['linear'], ['get', 'piste_km'], 5, 6 * scale + extra, 100, 12 * scale + extra, 500, 22 * scale + extra],
  ]

  let container: HTMLDivElement
  let map: maplibregl.Map | undefined = $state()
  let ready = $state(false)

  const points = $derived<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: areas.map((a) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [a.lng, a.lat] },
      properties: { id: a.id, name: a.name ?? 'Unnamed', piste_km: a.piste_km, match: matchIds.has(a.id) },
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
        layout: { 'circle-sort-key': ['+', ['case', ['get', 'match'], 1000, 0], ['get', 'piste_km']] },
        paint: {
          'circle-color': ['case', ['get', 'match'], ACCENT, '#9aa4ae'],
          'circle-opacity': ['case', ['get', 'match'], 0.9, 0.35],
          'circle-radius': radius(1),
          'circle-stroke-width': ['case', ['get', 'match'], 1.5, 0],
          'circle-stroke-color': '#fff',
        },
      })
      m.addLayer({
        id: 'pins-active',
        type: 'circle',
        source: 'pts',
        filter: ['boolean', false],
        paint: { 'circle-color': '#f08c00', 'circle-radius': radius(1, 3), 'circle-stroke-width': 3, 'circle-stroke-color': '#1b2430' },
      })
      m.addLayer({
        id: 'labels',
        type: 'symbol',
        source: 'pts',
        // Below zoom 7 only big areas get a name, so labels don't carpet the Alps.
        filter: ['all', ['get', 'match'], ['step', ['zoom'], ['>=', ['get', 'piste_km'], 60], 7, true]],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['get', 'piste_km'], 10, 11, 300, 14],
          'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
          'text-radial-offset': 1,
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
      m.on('moveend', () => onbounds(m.getBounds()))
      onbounds(m.getBounds())
      ready = true
    })
    map = m
    return () => m.remove()
  })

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
