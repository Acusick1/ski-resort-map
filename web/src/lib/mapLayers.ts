// How the land, the areas and their pistes are drawn.
import type * as maplibregl from 'maplibre-gl'
import { DIFFICULTIES } from './format'
import {
  ACTIVE_FILLS,
  ACTIVE_NAMES,
  BORDER,
  BORDER_EDGE,
  ELEVATION,
  FILLS,
  HILLSHADE,
  LAND,
  LIFTS,
  NAMES,
  OUTLINE_SOURCE,
  PISTE_EDGES,
  PISTE_SOURCE,
  PISTES,
  SOURCE,
  TERRAIN,
} from './layers'
import { UNNAMED } from './types'
import { palette } from '../prototype/palettes'

type Expression = maplibregl.ExpressionSpecification

export const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
export const NONE: Expression = ['boolean', false]

const DEM: maplibregl.RasterDEMSourceSpecification = {
  type: 'raster-dem',
  tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
  encoding: 'terrarium',
  tileSize: 512,
  maxzoom: 12,
  attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>',
}
const EXAGGERATION = 1.3

export const PISTE_ZOOM = 9
// Stands out from afar; white by the time the pistes show, so that they stand out.
const AREA_COLOUR: Expression = ['interpolate', ['linear'], ['zoom'], PISTE_ZOOM - 1, palette.area[0], PISTE_ZOOM, palette.area[1]]
const LIFT_ZOOM = 10.5

// Each area fades in over the zoom level after it stops being a speck. Close up the fill thins out,
// so the land and the pistes show through.
// PROTOTYPE: `fadeIn` holds the outlines back until the regions give way.
export const fillOpacity = (fadeIn?: [number, number]): Expression => [
  'interpolate',
  ['linear'],
  ['zoom'],
  ...Array.from({ length: 21 }, (_, i) => 3 + i / 2).flatMap((zoom) => [
    zoom,
    [
      '*',
      0.45 * Math.min(1, Math.max(0.45, 1 - (zoom - 9.5) * 0.35)) *
        (fadeIn ? Math.min(1, Math.max(0, (zoom - fadeIn[0]) / (fadeIn[1] - fadeIn[0]))) : 1),
      ['max', 0, ['min', 1, ['-', zoom, ['get', 'appears_at']]]],
    ],
  ]),
] as unknown as Expression
export const FILL_OPACITY = fillOpacity()

const widthByZoom = (low: number, high: number): Expression => [
  'interpolate',
  ['linear'],
  ['zoom'],
  8,
  low * 1.2,
  9,
  low * 1.2,
  10,
  low * 1.2,
  14,
  high,
]

// Under the roads and names.
export const addLand = (m: maplibregl.Map): void => {
  const layers = m.getStyle().layers
  const roads = layers.find((l) => 'source-layer' in l && l['source-layer'] === 'transportation')?.id
  m.addSource(ELEVATION, DEM)
  m.addSource(TERRAIN, DEM)
  m.addLayer(
    { id: LAND, type: 'color-relief', source: ELEVATION, paint: { 'color-relief-opacity': palette.landOpacity } },
    roads,
  )
  m.addLayer(
    {
      id: HILLSHADE,
      type: 'hillshade',
      source: ELEVATION,
      paint: {
        // Light over the whole Alps, where the full strength would be too dark.
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.12, 10, 0.45],
        'hillshade-shadow-color': palette.shadow,
        'hillshade-highlight-color': palette.highlight,
      },
    },
    roads,
  )
  // They stand on flat ground.
  for (const { id, type } of layers) if (type === 'fill-extrusion') m.setLayoutProperty(id, 'visibility', 'none')
  m.setTerrain({ source: TERRAIN, exaggeration: EXAGGERATION })
  m.setSky({
    'sky-color': palette.sky,
    'horizon-color': palette.fog,
    'fog-color': palette.fog,
    'sky-horizon-blend': 0.6,
    'horizon-fog-blend': 0.6,
    'fog-ground-blend': 0.75,
  })
}

export const addAreas = (m: maplibregl.Map): void => {
  const layers = m.getStyle().layers
  // Over the roads, and under the basemap's names.
  const names = layers[layers.findLastIndex((l) => l.type !== 'symbol') + 1]?.id
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const

  m.addSource(OUTLINE_SOURCE, { type: 'geojson', data: EMPTY })
  m.addLayer(
    {
      id: FILLS,
      type: 'fill',
      source: OUTLINE_SOURCE,
      filter: NONE,
      paint: { 'fill-color': AREA_COLOUR, 'fill-opacity': FILL_OPACITY, 'fill-antialias': false },
    },
    names,
  )
  m.addLayer(
    {
      id: ACTIVE_FILLS,
      type: 'fill',
      source: OUTLINE_SOURCE,
      filter: NONE,
      paint: { 'fill-color': AREA_COLOUR, 'fill-opacity': 0.35, 'fill-antialias': false },
    },
    names,
  )

  m.addSource(PISTE_SOURCE, { type: 'geojson', data: EMPTY })
  const isLift: Expression = ['get', 'lift']
  m.addLayer(
    {
      id: LIFTS,
      type: 'line',
      source: PISTE_SOURCE,
      minzoom: LIFT_ZOOM,
      filter: isLift,
      layout: round,
      paint: { 'line-color': '#333', 'line-width': widthByZoom(0.3, 1.5), 'line-opacity': 0.6 },
    },
    names,
  )
  m.addLayer(
    {
      id: PISTE_EDGES,
      type: 'line',
      source: PISTE_SOURCE,
      minzoom: PISTE_ZOOM,
      filter: ['!', isLift],
      layout: round,
      paint: { 'line-color': '#fff', 'line-width': widthByZoom(1.5, 6.5), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8.5, 0, 9.5, 0.9] },
    },
    names,
  )
  m.addLayer(
    {
      id: PISTES,
      type: 'line',
      source: PISTE_SOURCE,
      minzoom: PISTE_ZOOM,
      filter: ['!', isLift],
      layout: round,
      paint: {
        'line-color': [
          'match',
          ['coalesce', ['get', 'difficulty'], ''],
          ...DIFFICULTIES.flatMap((d) => [d.key, d.colour]),
          '#7a8290',
        ] as unknown as Expression,
        'line-width': widthByZoom(0.8, 4),
      },
    },
    names,
  )

  m.addLayer(
    {
      id: BORDER_EDGE,
      type: 'line',
      source: OUTLINE_SOURCE,
      filter: NONE,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#14202e', 'line-width': 4, 'line-blur': 2, 'line-opacity': 0.6 },
    },
    names,
  )
  m.addLayer(
    {
      id: BORDER,
      type: 'line',
      source: OUTLINE_SOURCE,
      filter: NONE,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': AREA_COLOUR, 'line-width': 2 },
    },
    names,
  )

  m.addSource(SOURCE, { type: 'geojson', data: EMPTY })
  // On top, so the basemap's names give way.
  const name: Pick<maplibregl.SymbolLayerSpecification, 'type' | 'source' | 'filter' | 'paint'> = {
    type: 'symbol',
    source: SOURCE,
    filter: NONE,
    // The reverse of the basemap's place names, which are dark on white.
    paint: { 'text-color': palette.name, 'text-halo-color': palette.nameEdge, 'text-halo-width': 1.4 },
  }
  const layout: maplibregl.SymbolLayerSpecification['layout'] = {
    'text-field': ['coalesce', ['get', 'name'], UNNAMED],
    'text-font': ['Noto Sans Bold'],
    'text-size': ['interpolate', ['linear'], ['get', 'piste_km'], 10, 11, 300, 14],
    'text-max-width': 9,
    'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'],
    'text-radial-offset': 0.7,
    'text-justify': 'auto',
    // Larger areas first.
    'symbol-sort-key': ['-', 0, ['get', 'piste_km']],
    'text-padding': 6,
  }
  m.addLayer({ ...name, id: NAMES, layout })
  m.addLayer({ ...name, id: ACTIVE_NAMES, layout: { ...layout, 'text-allow-overlap': true } })
}
