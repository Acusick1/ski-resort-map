// Each area's pistes and lifts, in a file of its own that the pipeline writes.
export type PisteCollection = GeoJSON.FeatureCollection<
  GeoJSON.MultiLineString,
  { lift: boolean; difficulty: string | null }
>

const pending = new Map<string, Promise<PisteCollection | null>>()

const fetchPistes = async (id: string): Promise<PisteCollection | null> => {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/pistes/${encodeURIComponent(id)}.geojson`)
    if (!response.ok) return null
    const data = (await response.json()) as PisteCollection | null
    return Array.isArray(data?.features) ? data : null
  } catch {
    return null
  }
}

// Fetches an area's file once. Resolves to null when that fails, and the next call tries again.
export const loadPistes = (id: string): Promise<PisteCollection | null> => {
  const known = pending.get(id)
  if (known) return known
  const loading = fetchPistes(id).then((data) => {
    if (data === null) pending.delete(id)
    return data
  })
  pending.set(id, loading)
  return loading
}
