// The `#map=zoom/lat/lng/bearing/pitch` hash, which MapLibre writes and reads.
export const PITCH = 62
// Never quite flat: MapLibre leaves a pitch of 0 out of the hash, which would look like an old link.
export const MIN_PITCH = 1
// Any more and the horizon comes into view, beyond which points on the map have no place on screen.
export const MAX_PITCH = 70

const withMap = (hash: string, map: string): string => {
  const params = new URLSearchParams(hash.replace('#', ''))
  params.set('map', map)
  return `#${decodeURIComponent(params.toString())}`
}

// Links from when the map was flat have no pitch, and MapLibre ignores a hash whose pitch is out of
// range. This gives them one.
export const withPitch = (hash: string): string => {
  const map = new URLSearchParams(hash.replace('#', '')).get('map')
  const [zoom, lat, lng, bearing = '0', pitch = String(PITCH)] = map?.split('/') ?? []
  if (lng === undefined) return hash
  const clamped = Math.min(Math.max(Number(pitch), MIN_PITCH), MAX_PITCH)
  return withMap(hash, [zoom, lat, lng, bearing, clamped].join('/'))
}

export type Camera = { center: { lng: number; lat: number }; zoom: number; bearing: number; pitch: number }

export const withCamera = (hash: string, { center, zoom, bearing, pitch }: Camera): string =>
  withMap(
    hash,
    [zoom.toFixed(2), center.lat.toFixed(5), center.lng.toFixed(5), bearing.toFixed(1), Math.round(pitch)].join('/'),
  )
