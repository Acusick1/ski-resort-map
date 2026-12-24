// Linked-area outlines, a separate file the pipeline writes beside the area data. Without it the
// areas have only their names.
export type OutlineGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon
export type OutlineCollection = GeoJSON.FeatureCollection<OutlineGeometry, { id: string }>

export const OUTLINES_URL = `${import.meta.env.BASE_URL}data/outlines.geojson`

export type Bounds = [[number, number], [number, number]]

export const outlineBounds = (geometry: OutlineGeometry): Bounds => {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const polygon of polygons) {
    for (const [x, y] of polygon[0] ?? []) {
      w = Math.min(w, x!)
      s = Math.min(s, y!)
      e = Math.max(e, x!)
      n = Math.max(n, y!)
    }
  }
  return [
    [w, s],
    [e, n],
  ]
}

// About the narrowest an area can be and still look like one, rather than a speck.
const SPECK_PX = 5

// The zoom from which an area is wider than a speck, at the middle of the map.
export const appearsAt = ([[w, s], [e, n]]: Bounds): number => {
  const degrees = Math.max(e - w, (n - s) / Math.cos((s * Math.PI) / 180))
  return Math.log2((SPECK_PX * 360) / (512 * degrees))
}

let pending: Promise<OutlineCollection | null> | undefined

// Fetches once; resolves to null when the file is missing or unreadable.
export const loadOutlines = (): Promise<OutlineCollection | null> =>
  (pending ??= fetch(OUTLINES_URL)
    .then((response) => (response.ok ? (response.json() as Promise<unknown>) : null))
    .then((json) => (isCollection(json) ? json : null))
    .catch(() => null))

const isCollection = (json: unknown): json is OutlineCollection =>
  typeof json === 'object' && json !== null && Array.isArray((json as { features?: unknown }).features)
