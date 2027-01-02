// How the land, the areas and their pistes are drawn.
import type * as maplibregl from 'maplibre-gl'
import { DIFFICULTIES } from './format'
import type { Altitude } from './filters'
import { aprilColour, landColour, LOWLAND } from './land'
import {
  ACTIVE_FILLS,
  ACTIVE_MARKERS,
  ACTIVE_NAMES,
  APRIL,
  APRIL_LAND,
  ELEVATION,
  FILLS,
  HILLSHADE,
  LAND,
  LIFTS,
  MARKER_SOURCE,
  MARKERS,
  NAMES,
  OUTLINE_SOURCE,
  OUTLINES,
  PISTE_EDGES,
  PISTE_SOURCE,
  PISTES,
  SOURCE,
  TERRAIN,
} from './layers'
import { UNNAMED, type AprilLevel } from './types'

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

// How often April had snow, as if it were elevation: see april_land.py in the pipeline.
const april = (): maplibregl.RasterDEMSourceSpecification => ({
  type: 'raster-dem',
  tiles: [`${new URL(`${import.meta.env.BASE_URL}data/april-land/`, document.baseURI).href}{z}/{x}/{y}.png`],
  encoding: 'terrarium',
  tileSize: 512,
  // As [april_land] in pipeline/config.toml has them.
  minzoom: 2,
  maxzoom: 8,
})
const EXAGGERATION = 1.3

export const PISTE_ZOOM = 9
// The areas, their markers and their names.
const AREA_COLOUR = '#ffffff'
// Sets the markers and names off from snow.
const AREA_EDGE = '#0c0f16'
const LIFT_ZOOM = 10.5
// The outlines fade in over a zoom level from here, and are clear enough to click halfway.
const OUTLINE_ZOOM = 6.5
export const OUTLINE_SEEN_ZOOM = OUTLINE_ZOOM + 0.5

// Each area fades in over the zoom level after it stops being a speck. Close up the fill thins out,
// so the land and the pistes show through.
const FILL_OPACITY = [
  'interpolate',
  ['linear'],
  ['zoom'],
  ...Array.from({ length: 21 }, (_, i) => 3 + i / 2).flatMap((zoom) => [
    zoom,
    [
      '*',
      0.45 * Math.min(1, Math.max(0.45, 1 - (zoom - 9.5) * 0.35)),
      ['max', 0, ['min', 1, ['-', zoom, ['get', 'appears_at']]]],
    ],
  ]),
] as unknown as Expression

const byZoom = (...stops: [zoom: number, value: Expression | number][]): Expression =>
  ['interpolate', ['linear'], ['zoom'], ...stops.flat()] as unknown as Expression

// Up to zoom 10, a fifth wider than an even growth would be, so that the colours aren't lost. `scale`
// widens each piste by its difficulty.
const pisteWidth = (far: number, near: number, scale: (width: number) => Expression | number = (w) => w): Expression =>
  byZoom([PISTE_ZOOM, scale(far * 1.2)], [10, scale((far + (near - far) / 5) * 1.2)], [14, scale(near)])

const PISTE_EDGE_OPACITY = 0.9
// What a faded piste keeps. Any less and areas look empty, and black pistes vanish on the dark map.
const FADED_OPACITY = 0.4
// How much wider the chosen pistes are.
const CHOSEN_WIDTH = 1.7

// Widens the pistes of the chosen difficulties and fades the rest, ungraded ones included. Null draws
// them all as usual.
export const fadePistes = (m: maplibregl.Map, chosen: readonly string[] | null): void => {
  const by = (yes: number, no: number): Expression | number =>
    chosen === null ? yes : (['match', ['coalesce', ['get', 'difficulty'], ''], [...chosen], yes, no] as Expression)
  const scale = (w: number): Expression | number => (chosen === null ? w : by(w * CHOSEN_WIDTH, w))
  m.setPaintProperty(PISTES, 'line-width', pisteWidth(0.8, 4, scale))
  m.setPaintProperty(PISTE_EDGES, 'line-width', pisteWidth(1.5, 6.5, scale))
  m.setPaintProperty(PISTES, 'line-opacity', by(1, FADED_OPACITY))
  m.setPaintProperty(PISTE_EDGES, 'line-opacity', pisteEdgeOpacity(by(PISTE_EDGE_OPACITY, FADED_OPACITY * PISTE_EDGE_OPACITY)))
  // The chosen ones on top.
  m.setLayoutProperty(PISTES, 'line-sort-key', by(1, 0))
  m.setLayoutProperty(PISTE_EDGES, 'line-sort-key', by(1, 0))
}

// Half faded in when the pistes first show, so that the edges don't wash out their colours.
const pisteEdgeOpacity = (full: Expression | number): Expression => byZoom([PISTE_ZOOM - 0.5, 0], [PISTE_ZOOM + 0.5, full])

// The areas take over from their markers.
const MARKER_OPACITY = byZoom([PISTE_ZOOM - 1, 1], [PISTE_ZOOM, 0])
// Not a name the basemap's own images use.
const MARKER = 'ski-area-marker'
const MARKER_PX = 10

const drawMarker = (scale: number): ImageData => {
  const canvas = document.createElement('canvas')
  const size = (canvas.width = canvas.height = (MARKER_PX + 2) * scale)
  const context = canvas.getContext('2d')!
  const edge = 1.5 * scale
  context.arc(size / 2, size / 2, (MARKER_PX * scale - edge) / 2, 0, 2 * Math.PI)
  context.fillStyle = AREA_COLOUR
  context.fill()
  context.lineWidth = edge
  context.strokeStyle = AREA_EDGE
  context.stroke()
  return context.getImageData(0, 0, size, size)
}

const WATER = '#1d273a'
const COVER = '#35435c'
const BUILT = '#475773'
const BASEMAP: Record<string, string> = {
  water: WATER,
  waterway: WATER,
  landcover: COVER,
  landuse: COVER,
  transportation: BUILT,
  aeroway: BUILT,
  building: BUILT,
  boundary: '#7485a3',
}
const PLACE_NAMES = '#b7c2d3'

// The style in the map's own colours. By source layer, as the ids are the style's own. Done before
// the map loads it, as the map would fade from the old colours to new ones.
export const repaint = (style: maplibregl.StyleSpecification): maplibregl.StyleSpecification => ({
  ...style,
  layers: style.layers.map((layer) => {
    const of = 'source-layer' in layer ? layer['source-layer'] : undefined
    const colour = of && BASEMAP[of]
    if (layer.type === 'background') return { ...layer, paint: { 'background-color': LOWLAND } }
    if (layer.type === 'symbol' && of === 'place') return { ...layer, paint: { ...layer.paint, 'text-color': PLACE_NAMES } }
    if (colour && layer.type === 'line') return { ...layer, paint: { ...layer.paint, 'line-color': colour } }
    if (colour && layer.type === 'fill') {
      // A pattern would hide the colour.
      const { 'fill-pattern': _, ...paint } = layer.paint ?? {}
      return { ...layer, paint: { ...paint, 'fill-color': colour } }
    }
    return layer
  }),
})

// Takes the faded markers off the map, as they would still take up room and clicks. Not by zoom
// limits: those also apply to each tile, and a tilted map is drawn from tiles of several zooms.
export const showMarkers = (m: maplibregl.Map, show: boolean): void => {
  for (const layer of [MARKERS, ACTIVE_MARKERS]) m.setLayoutProperty(layer, 'visibility', show ? 'visible' : 'none')
  m.setLayoutProperty(NAMES, 'icon-image', show ? MARKER : undefined)
}

// Colours the land by April snow from a level, or by altitude when that is null.
export const colourLand = (m: maplibregl.Map, altitude: Altitude, level: AprilLevel | null): void => {
  m.setPaintProperty(LAND, 'color-relief-color', landColour(altitude))
  if (level !== null) m.setPaintProperty(APRIL_LAND, 'color-relief-color', aprilColour(level))
  m.setLayoutProperty(LAND, 'visibility', level === null ? 'visible' : 'none')
  m.setLayoutProperty(APRIL_LAND, 'visibility', level === null ? 'none' : 'visible')
}

// Under the roads and names.
export const addLand = (m: maplibregl.Map): void => {
  const layers = m.getStyle().layers
  const roads = layers.find((l) => 'source-layer' in l && l['source-layer'] === 'transportation')?.id
  m.addSource(ELEVATION, DEM)
  m.addSource(TERRAIN, DEM)
  m.addLayer({ id: LAND, type: 'color-relief', source: ELEVATION }, roads)
  // The map loads the tiles only once the layer shows.
  m.addSource(APRIL, april())
  m.addLayer({ id: APRIL_LAND, type: 'color-relief', source: APRIL, layout: { visibility: 'none' } }, roads)
  m.addLayer(
    {
      id: HILLSHADE,
      type: 'hillshade',
      source: ELEVATION,
      paint: {
        // Light over the whole Alps, where the full strength would be too dark.
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.12, 10, 0.45],
        'hillshade-shadow-color': '#0f1626',
        'hillshade-highlight-color': '#7d90b1',
      },
    },
    roads,
  )
  // They stand on flat ground.
  for (const { id, type } of layers) if (type === 'fill-extrusion') m.setLayoutProperty(id, 'visibility', 'none')
  m.setTerrain({ source: TERRAIN, exaggeration: EXAGGERATION })
  m.setSky({
    'sky-color': '#24314c',
    'horizon-color': '#3b4a65',
    'fog-color': '#3b4a65',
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

  m.addLayer(
    {
      id: OUTLINES,
      type: 'line',
      source: OUTLINE_SOURCE,
      filter: NONE,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': AREA_COLOUR,
        'line-width': byZoom([7, 0.8], [PISTE_ZOOM, 1.5]),
        'line-opacity': byZoom([OUTLINE_ZOOM, 0], [OUTLINE_ZOOM + 1, 1]),
      },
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
      paint: { 'line-color': '#333', 'line-width': byZoom([PISTE_ZOOM, 0.3], [14, 1.5]), 'line-opacity': 0.6 },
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
      paint: {
        'line-color': AREA_COLOUR,
        'line-width': pisteWidth(1.5, 6.5),
        'line-opacity': pisteEdgeOpacity(PISTE_EDGE_OPACITY),
      },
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
        'line-width': pisteWidth(0.8, 4),
      },
    },
    names,
  )

  m.addImage(MARKER, drawMarker(3), { pixelRatio: 3 })
  // Larger areas first.
  const sort: Expression = ['-', 0, ['get', 'piste_km']]
  // Shared, so that MARKERS and NAMES thin out the same markers.
  const icon = { 'icon-padding': 1, 'symbol-sort-key': sort } as const

  m.addSource(MARKER_SOURCE, { type: 'geojson', data: EMPTY })
  m.addSource(SOURCE, { type: 'geojson', data: EMPTY })
  // The map places symbols from the top layer down, each where those before it leave room. So the
  // basemap's names give way to these, and a marker in MARKERS shows only where NAMES has none yet.
  const markerLayer = {
    type: 'symbol',
    source: MARKER_SOURCE,
    filter: NONE,
    paint: { 'icon-opacity': MARKER_OPACITY },
  } as const
  const nameLayer = {
    type: 'symbol',
    source: SOURCE,
    filter: NONE,
    paint: { 'text-color': AREA_COLOUR, 'text-halo-color': AREA_EDGE, 'text-halo-width': 1.4 },
  } as const
  const nameLayout: maplibregl.SymbolLayerSpecification['layout'] = {
    'text-field': ['coalesce', ['get', 'name'], UNNAMED],
    'text-font': ['Noto Sans Bold'],
    'text-size': ['interpolate', ['linear'], ['get', 'piste_km'], 10, 11, 300, 14],
    'text-max-width': 9,
    'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
    'text-radial-offset': 0.7,
    'text-justify': 'auto',
    'text-padding': 6,
    'symbol-sort-key': sort,
  }
  m.addLayer({ ...markerLayer, id: MARKERS, layout: { ...icon, 'icon-image': MARKER } })
  m.addLayer({
    ...nameLayer,
    id: NAMES,
    layout: { ...nameLayout, ...icon, 'icon-image': MARKER, 'text-optional': true },
    paint: { ...nameLayer.paint, 'icon-opacity': MARKER_OPACITY },
  })
  m.addLayer({ ...markerLayer, id: ACTIVE_MARKERS, layout: { ...icon, 'icon-image': MARKER, 'icon-allow-overlap': true } })
  m.addLayer({ ...nameLayer, id: ACTIVE_NAMES, layout: { ...nameLayout, 'text-allow-overlap': true } })
}
