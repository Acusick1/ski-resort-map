// Linked-area outlines, a separate file the pipeline writes beside the area data. The app fetches
// it on the first hover or select; without it the app works as before, with no outlines.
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

let pending: Promise<OutlineCollection | null> | undefined

// Fetches once; resolves to null when the file is missing or unreadable.
export const loadOutlines = (): Promise<OutlineCollection | null> =>
  (pending ??= fetch(OUTLINES_URL)
    .then((response) => (response.ok ? (response.json() as Promise<unknown>) : null))
    .then((json) => (isCollection(json) ? json : null))
    .catch(() => null))

const isCollection = (json: unknown): json is OutlineCollection =>
  typeof json === 'object' && json !== null && Array.isArray((json as { features?: unknown }).features)
