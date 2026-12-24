<script lang="ts">
  // PROTOTYPE - throwaway. Four ways to show altitude on the map, over the real app and filters.
  import * as maplibregl from 'maplibre-gl'
  import { untrack } from 'svelte'
  import { kmAbove, type FilterState } from '../filters'
  import { ACTIVE, CONTEXT, OUTLINE_FILL, PIN_LABELS, PINS } from '../layers'
  import { PIN_SCALE, pinRadius } from '../pins'
  import type { AreaCollection } from '../types'
  import { LOW, proto, RAMP, rampColour, VARIANTS, type VariantKey } from './state.svelte'

  let {
    map,
    areas,
    filters = $bindable(),
    shown,
  }: {
    map: maplibregl.Map
    areas: AreaCollection | null
    filters: FilterState
    // The pins the app is drawing.
    shown: Set<string>
  } = $props()

  type Expr = maplibregl.ExpressionSpecification
  const MIN = 1000
  const MAX = 3500
  const altitude = $derived(filters.altitude as number)
  const variant = $derived(proto.variant)
  const wash = $derived(variant === 'A' || variant === 'C')

  const EMPTY = { type: 'FeatureCollection' as const, features: [] }
  const DEM: maplibregl.RasterDEMSourceSpecification = {
    type: 'raster-dem',
    tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
    encoding: 'terrarium',
    tileSize: 512,
    maxzoom: 12,
    attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
  }

  const setUp = (m: maplibregl.Map): void => {
    m.addSource('p-dem', DEM)
    // MapLibre advises a separate source for the mesh.
    m.addSource('p-dem-mesh', DEM)
    const underRoads = 'tunnel_motorway_link_casing'
    m.addLayer(
      {
        id: 'p-wash',
        type: 'color-relief',
        source: 'p-dem',
        layout: { visibility: 'none' },
        paint: { 'color-relief-opacity': 0.8, 'color-relief-color': washColours(untrack(() => altitude)) },
      },
      underRoads,
    )
    m.addLayer(
      {
        id: 'p-shade',
        type: 'hillshade',
        source: 'p-dem',
        layout: { visibility: 'none' },
        paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.12, 10, 0.45], 'hillshade-shadow-color': '#38424f' },
      },
      underRoads,
    )
    m.addSource('p-runs', { type: 'geojson', data: EMPTY })
    const line = { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' } as const
    const width = (low: number, high: number): Expr => ['interpolate', ['linear'], ['zoom'], 9, low, 14, high]
    m.addLayer({ id: 'p-lifts', type: 'line', source: 'p-runs', minzoom: 10.5, filter: ['==', ['get', 'k'], 'lift'], layout: { ...line }, paint: { 'line-color': '#333', 'line-width': width(0.3, 1.5), 'line-opacity': 0.6 } }, CONTEXT)
    m.addLayer({ id: 'p-runs-case', type: 'line', source: 'p-runs', minzoom: 9, filter: ['==', ['get', 'k'], 'run'], layout: { ...line }, paint: { 'line-color': '#fff', 'line-width': width(1.5, 6.5) } }, CONTEXT)
    m.addLayer({ id: 'p-runs', type: 'line', source: 'p-runs', minzoom: 9, filter: ['==', ['get', 'k'], 'run'], layout: { ...line }, paint: { 'line-width': width(0.8, 4) } }, CONTEXT)

    const [first, ...rest] = PIN_SCALE.map(([z, f]) => [z, ['*', ['sqrt', ['get', 'above']], f]] as [number, Expr])
    m.addSource('p-inner', { type: 'geojson', data: EMPTY })
    m.addLayer(
      {
        id: 'p-inner',
        type: 'circle',
        source: 'p-inner',
        layout: { visibility: 'none', 'circle-sort-key': ['get', 'piste_km'] },
        paint: {
          'circle-color': '#4b3594',
          'circle-pitch-scale': 'viewport',
          'circle-radius': ['interpolate', ['linear'], ['zoom'], ...first!, ...rest.flat()] as Expr,
        },
      },
      PIN_LABELS,
    )
    m.addSource('p-towers', { type: 'geojson', data: EMPTY })
    m.addLayer(
      {
        id: 'p-towers',
        type: 'fill-extrusion',
        source: 'p-towers',
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['get', 'colour'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'top'],
          'fill-extrusion-opacity': 0.92,
        },
      },
      PIN_LABELS,
    )
  }

  // Below the altitude a pale veil; above it the ramp, from a hard edge.
  const washColours = (at: number): Expr => {
    const stops = [
      [at - 1, 'rgba(255,255,255,0.45)'],
      [at, rampColour(at)],
      ...RAMP.filter(([m]) => m > at),
      [4300, '#f4effa'],
    ]
    return ['interpolate', ['linear'], ['elevation'], ...stops.flat()] as unknown as Expr
  }

  let ready = $state(false)
  $effect(() => {
    untrack(() => setUp(map))
    ;(window as unknown as { __map: maplibregl.Map }).__map = map
    map.once('idle', () => console.log('PROTO idle', proto.variant, Math.round(performance.now())))
    ready = true
  })

  const show = (id: string, on: boolean): void => {
    map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }

  $effect(() => {
    if (!ready) return
    show('p-wash', wash)
    show('p-shade', wash)
    for (const id of ['p-lifts', 'p-runs-case', 'p-runs']) show(id, wash)
    show('p-inner', variant === 'B')
    show('p-towers', variant === 'D')
    show('building-3d', variant === '0')
    map.setPaintProperty(PINS, 'circle-color', variant === 'B' ? '#e9b7ae' : '#e8472f')
    // Pins get out of the way of the pistes close up, and of the towers always.
    const fade: Expr = ['interpolate', ['linear'], ['zoom'], 10, 1, 11.5, 0]
    for (const id of [PINS, ACTIVE]) {
      const opacity = variant === 'D' ? 0 : wash ? fade : 1
      map.setPaintProperty(id, 'circle-opacity', opacity)
      map.setPaintProperty(id, 'circle-stroke-opacity', opacity)
    }
    map.setPaintProperty(OUTLINE_FILL, 'fill-opacity', wash ? 0 : 0.12)
  })

  $effect(() => {
    if (!ready) return
    if (variant === 'C') {
      map.setTerrain({ source: 'p-dem-mesh', exaggeration: proto.exaggeration })
      map.setSky({ 'sky-color': '#7fb2e0', 'horizon-color': '#e6eff7', 'fog-color': '#e6eff7', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75 })
    } else map.setTerrain(null)
  })

  let lastVariant: VariantKey | null = null
  $effect(() => {
    if (!ready || lastVariant === variant) return
    const first = lastVariant === null
    lastVariant = variant
    const pitch = variant === 'C' ? 62 : variant === 'D' ? 50 : 0
    if (first && variant === '0') return
    map.easeTo({ pitch, bearing: pitch === 0 ? 0 : map.getBearing(), duration: 800 })
  })

  $effect(() => {
    if (ready) map.setPaintProperty('p-wash', 'color-relief-color', washColours(altitude))
  })

  $effect(() => {
    if (!ready) return
    // On the wash, the ramp would vanish into the ground, so pistes run warm there.
    const warm: Expr = ['case', ['<', ['get', 'e'], altitude], LOW, ['interpolate', ['linear'], ['get', 'e'], 1000, '#ffd166', 2000, '#f78c1f', 3000, '#c1121f', 3500, '#7a0016']] as unknown as Expr
    const byDifficulty: Expr = ['match', ['get', 'd'], 'green', '#2f9e44', 'blue', '#1c7ed6', 'red', '#e03131', '#1b1b1b']
    map.setPaintProperty('p-runs', 'line-color', proto.pistes === 'altitude' ? warm : byDifficulty)
    const faint: Expr = ['case', ['<', ['get', 'e'], altitude], 0.8, 1]
    map.setPaintProperty('p-runs', 'line-opacity', faint)
    map.setPaintProperty('p-runs-case', 'line-opacity', ['case', ['<', ['get', 'e'], altitude], 0.35, 0.9])
  })

  let zoom = $state(untrack(() => map.getZoom()))
  $effect(() => {
    const onZoom = (): void => void (zoom = map.getZoom())
    map.on('zoomend', onZoom)
    return () => map.off('zoomend', onZoom)
  })

  // 25 MB raw, so only once a variant that needs it is zoomed in.
  let asked = false
  $effect(() => {
    if (!ready || !wash || asked || zoom < 8.5) return
    asked = true
    map.getSource<maplibregl.GeoJSONSource>('p-runs')?.setData(`${import.meta.env.BASE_URL}data/prototype-runs.geojson`)
  })

  const visible = $derived(areas?.features.filter((f) => shown.has(f.properties.id)) ?? [])

  $effect(() => {
    if (!ready || variant !== 'B') return
    map.getSource<maplibregl.GeoJSONSource>('p-inner')?.setData({
      type: 'FeatureCollection',
      features: visible.flatMap((f) => {
        const above = kmAbove(f.properties, altitude)
        return above > 0 ? [{ type: 'Feature' as const, geometry: f.geometry, properties: { above, piste_km: f.properties.piste_km } }] : []
      }),
    })
  })

  // As wide as the pin it replaces and in proportion to altitude, whatever the zoom.
  const PX_PER_M = 0.045
  $effect(() => {
    if (!ready || variant !== 'D') return
    const features = visible.flatMap((f): GeoJSON.Feature[] => {
      const p = f.properties
      const [lng, lat] = f.geometry.coordinates as [number, number]
      const degPerPx = 360 / (512 * 2 ** zoom)
      const metresPerPx = (degPerPx * 111320) * Math.cos((lat * Math.PI) / 180)
      const up = PX_PER_M * metresPerPx
      const box = (r: number): GeoJSON.Polygon => {
        const ring = Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * 2 * Math.PI
          return [lng + r * degPerPx * Math.cos(a), lat + r * degPerPx * Math.cos((lat * Math.PI) / 180) * Math.sin(a)]
        })
        return { type: 'Polygon', coordinates: [ring] }
      }
      const r = Math.max(2, pinRadius(p.piste_km, zoom) * 0.85)
      const floors = Object.keys(p.piste_km_by_band).map(Number)
      if (floors.length === 0) return []
      const stem: GeoJSON.Feature = { type: 'Feature', geometry: box(r * 0.35), properties: { base: 0, top: Math.min(...floors) * up, colour: '#d5d8dc' } }
      const widest = Math.max(...Object.values(p.piste_km_by_band))
      return [
        stem,
        ...floors.map((floor): GeoJSON.Feature => ({
          type: 'Feature',
          geometry: box(r * Math.max(0.35, Math.sqrt(p.piste_km_by_band[String(floor)]! / widest))),
          properties: { base: floor * up, top: (floor + 250) * up, colour: floor >= altitude ? rampColour(floor) : LOW },
        })),
      ]
    })
    map.getSource<maplibregl.GeoJSONSource>('p-towers')?.setData({ type: 'FeatureCollection', features })
  })

  const highUp = $derived(areas?.features.filter((f) => kmAbove(f.properties, altitude) >= 10).length ?? 0)

  const PLACES: { name: string; view: maplibregl.CameraOptions }[] = [
    { name: 'Alps', view: { center: [9.3, 46.3], zoom: 6.6 } },
    { name: '3 Vallées', view: { center: [6.58, 45.34], zoom: 11.3, bearing: 165 } },
    { name: 'Zermatt', view: { center: [7.73, 45.98], zoom: 11.6, bearing: 195 } },
    { name: 'Sölden', view: { center: [10.96, 46.94], zoom: 11.6, bearing: 220 } },
  ]
  const go = (view: maplibregl.CameraOptions): void => {
    const flat = variant !== 'C' && variant !== 'D'
    void map.flyTo({ ...view, bearing: flat ? 0 : (view.bearing ?? 0), pitch: flat ? 0 : variant === 'C' ? 64 : 50, duration: 2500 })
  }

  const step = (by: number): void => {
    const i = VARIANTS.findIndex((v) => v.key === proto.variant)
    choose(VARIANTS[(i + by + VARIANTS.length) % VARIANTS.length]!.key)
  }
  const choose = (key: VariantKey): void => {
    proto.variant = key
    const params = new URLSearchParams(location.search)
    params.set('variant', key)
    history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`)
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof Element && e.target.closest('input, textarea, select, canvas, [contenteditable]')) return
    if (e.key === 'ArrowLeft') step(-1)
    if (e.key === 'ArrowRight') step(1)
  }
  const pct = (m: number): number => ((m - MIN) / (MAX - MIN)) * 100
  const track = $derived(
    `linear-gradient(to right, ${LOW} ${pct(altitude)}%, ${RAMP.filter(([m]) => m >= altitude || m === RAMP.findLast(([x]) => x <= altitude)?.[0])
      .map(([m, c]) => `${c} ${Math.max(pct(m), pct(altitude))}%`)
      .join(', ')})`,
  )
</script>

<svelte:window onkeydown={onKey} />

{#if import.meta.env.DEV}
  <aside class="bar" aria-label="Prototype">
    <div class="row">
      <button onclick={() => step(-1)} aria-label="Previous variant">←</button>
      {#each VARIANTS as v (v.key)}
        <button class={{ on: v.key === variant }} onclick={() => choose(v.key)}>{v.key} · {v.name}</button>
      {/each}
      <button onclick={() => step(1)} aria-label="Next variant">→</button>
    </div>
    <div class="row">
      <label>
        Altitude <b>{altitude.toLocaleString('en')} m</b>
        <input type="range" min={MIN} max={MAX} step="250" bind:value={() => altitude, (v) => (filters.altitude = v as FilterState['altitude'])} style:background={track} />
      </label>
      <span>{highUp} areas have ≥ 10 km above</span>
    </div>
    <div class="row">
      {#each PLACES as p (p.name)}<button onclick={() => go(p.view)}>{p.name}</button>{/each}
      {#if wash}
        <button onclick={() => (proto.pistes = proto.pistes === 'altitude' ? 'difficulty' : 'altitude')}>Pistes by {proto.pistes}</button>
      {/if}
      {#if variant === 'C'}
        <label>Height ×{proto.exaggeration} <input type="range" min="1" max="2.5" step="0.1" bind:value={proto.exaggeration} /></label>
      {/if}
    </div>
  </aside>
{/if}

<style>
  .bar {
    position: absolute;
    bottom: 34px;
    left: calc((100% + var(--panel-right)) / 2);
    z-index: 5;
    display: grid;
    gap: 8px;
    max-width: calc(100% - var(--panel-right) - 24px);
    padding: 10px 14px;
    transform: translateX(-50%);
    border-radius: 14px;
    background: #15191f;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.45);
    color: #fff;
    font-size: 13px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 10px;
  }
  button {
    padding: 4px 9px;
    border: 1px solid #55606e;
    border-radius: 99px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .on {
    background: #ffd166;
    color: #15191f;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  input[type='range'] {
    width: 170px;
    height: 8px;
    appearance: none;
    border-radius: 9px;
    background: #55606e;
  }
  input[type='range']::-webkit-slider-thumb {
    width: 16px;
    height: 16px;
    appearance: none;
    border: 2px solid #15191f;
    border-radius: 50%;
    background: #fff;
  }
</style>
