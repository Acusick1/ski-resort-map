<script lang="ts">
  import { onMount } from 'svelte'
  import * as maplibregl from 'maplibre-gl'
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
  import { CLUSTER_COUNT, CLUSTERS, PIN_LABELS, PINS, SELECTED, SOURCE } from './layers'
  import { UNNAMED, type AreaCollection, type AreaProperties } from './types'

  let {
    areas,
    selectedId,
    onselect,
  }: {
    areas: AreaCollection | null
    selectedId: string | null
    onselect: (id: string | null) => void
  } = $props()

  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href)

  const EMPTY: AreaCollection = { type: 'FeatureCollection', features: [] }
  const CLUSTER_MAX_ZOOM = 7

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
      instance.addSource(SOURCE, {
        type: 'geojson',
        data: EMPTY,
        cluster: true,
        clusterRadius: 40,
        clusterMaxZoom: CLUSTER_MAX_ZOOM - 1,
      })
      instance.addLayer({
        id: CLUSTERS,
        type: 'circle',
        source: SOURCE,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['step', ['get', 'point_count'], '#51a7f9', 10, '#2f7de1', 50, '#1b4fa8'],
          'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 50, 28],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      })
      instance.addLayer({
        id: CLUSTER_COUNT,
        type: 'symbol',
        source: SOURCE,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 13,
          'text-allow-overlap': true,
        },
        paint: { 'text-color': '#fff' },
      })
      instance.addLayer({
        id: PINS,
        type: 'circle',
        source: SOURCE,
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': '#e8472f',
          'circle-radius': pinRadius(0),
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      })
      instance.addLayer({
        id: SELECTED,
        type: 'circle',
        source: SOURCE,
        filter: ['boolean', false],
        paint: {
          'circle-color': '#e8472f',
          'circle-radius': pinRadius(3),
          'circle-stroke-width': 3,
          'circle-stroke-color': '#1b2430',
        },
      })
      instance.addLayer({
        id: PIN_LABELS,
        type: 'symbol',
        source: SOURCE,
        minzoom: CLUSTER_MAX_ZOOM,
        filter: ['!', ['has', 'point_count']],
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

      for (const layer of [CLUSTERS, PINS]) {
        instance.on('mouseenter', layer, () => (instance.getCanvas().style.cursor = 'pointer'))
        instance.on('mouseleave', layer, () => (instance.getCanvas().style.cursor = ''))
      }

      instance.on('click', async (e) => {
        const [hit] = instance.queryRenderedFeatures(e.point, { layers: [CLUSTERS, PINS] })
        if (!hit) {
          onselect(null)
          return
        }
        if (hit.layer.id === CLUSTERS) {
          const source = instance.getSource<maplibregl.GeoJSONSource>(SOURCE)
          const clusterId = hit.properties['cluster_id'] as number
          const zoom = await source?.getClusterExpansionZoom(clusterId)
          if (zoom !== undefined && hit.geometry.type === 'Point') {
            const [lng, lat] = hit.geometry.coordinates
            instance.easeTo({ center: [lng, lat], zoom })
          }
          return
        }
        onselect((hit.properties as AreaProperties).id)
      })

      ready = true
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

  $effect(() => {
    if (!map || !ready) return
    map.setFilter(
      SELECTED,
      selectedId === null ? ['boolean', false] : ['==', ['get', 'id'], selectedId],
    )
  })
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    position: absolute;
    inset: 0;
  }
</style>
