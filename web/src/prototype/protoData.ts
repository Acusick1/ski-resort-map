// PROTOTYPE — throwaway. Question: which layout makes picking a resort usable?
// Three variants on the existing route, switchable via ?variant=A|B|C (dev builds only).
//
// The pipeline does not yet produce altitude bands or area outlines, so both are
// STAND-INS estimated here from base/summit/piste km. They look plausible, not real.

import type { AreaFeature, AreaProperties } from '../lib/types'

export const BAND_M = 250
export const ALTITUDES = [1500, 2000, 2500, 3000] as const

export type Band = { from: number; km: number }

export type ProtoArea = AreaProperties & {
  lng: number
  lat: number
  bands: Band[]
  outline: GeoJSON.Polygon
}

// Triangular distribution of piste km between base and summit, peaking 60% of the way up.
const estimateBands = (p: AreaProperties): Band[] => {
  const base = p.base_elevation_m
  const summit = p.summit_elevation_m
  if (base === null || summit === null || summit <= base) return []
  const peak = base + 0.6 * (summit - base)
  const cdf = (x: number): number => {
    if (x <= base) return 0
    if (x >= summit) return 1
    if (x <= peak) return (x - base) ** 2 / ((summit - base) * (peak - base))
    return 1 - (summit - x) ** 2 / ((summit - base) * (summit - peak))
  }
  const bands: Band[] = []
  for (let from = Math.floor(base / BAND_M) * BAND_M; from < summit; from += BAND_M) {
    bands.push({ from, km: p.piste_km * (cdf(from + BAND_M) - cdf(from)) })
  }
  return bands
}

export const kmAbove = (a: ProtoArea, altitude: number): number =>
  a.bands.reduce((sum, b) => {
    if (b.from >= altitude) return sum + b.km
    if (b.from + BAND_M > altitude) return sum + (b.km * (b.from + BAND_M - altitude)) / BAND_M
    return sum
  }, 0)

// A squashed circle whose size grows with piste km.
const estimateOutline = (lng: number, lat: number, km: number): GeoJSON.Polygon => {
  const r = 0.6 * Math.sqrt(km) + 0.8
  const ring: [number, number][] = []
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * 2 * Math.PI
    const wobble = 1 + 0.15 * Math.sin(3 * t + lng)
    const dy = (r * wobble * 0.75 * Math.sin(t)) / 111
    const dx = (r * wobble * Math.cos(t)) / (111 * Math.cos((lat * Math.PI) / 180))
    ring.push([lng + dx, lat + dy])
  }
  return { type: 'Polygon', coordinates: [ring] }
}

export const toProto = (f: AreaFeature): ProtoArea => {
  const [lng, lat] = f.geometry.coordinates as [number, number]
  return {
    ...f.properties,
    lng,
    lat,
    bands: estimateBands(f.properties),
    outline: estimateOutline(lng, lat, f.properties.piste_km),
  }
}

// Sliders step through "nice" stops so skewed data still spreads across the track.
export const STOPS = {
  piste: [0, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 600],
  vertical: [0, 200, 400, 600, 800, 1000, 1200, 1500, 2000, 2800],
  high: [0, 5, 10, 20, 30, 50, 75, 100, 150, 200, 400],
  snow: [1, 2, 3, 4, 5],
}

export type Level = 'beginner' | 'intermediate' | 'expert'

// null = no bound. Values are real numbers so the min/max boxes can take anything.
export type Bound = number | null
export type ProtoFilters = {
  altitude: number
  high: Bound // minimum km of piste above altitude
  piste: [Bound, Bound]
  vertical: [Bound, Bound]
  snow: Bound // minimum 1–5
  glacier: boolean
  levels: Level[]
}

export const emptyProtoFilters = (): ProtoFilters => ({
  altitude: 2000,
  high: null,
  piste: [null, null],
  vertical: [null, null],
  snow: null,
  glacier: false,
  levels: [],
})

const inRange = (v: number | null, [lo, hi]: [Bound, Bound]): boolean =>
  (lo === null || (v !== null && v >= lo)) && (hi === null || (v !== null && v <= hi))

export const matchesProto = (a: ProtoArea, f: ProtoFilters): boolean =>
  (f.high === null || kmAbove(a, f.altitude) >= f.high) &&
  inRange(a.piste_km, f.piste) &&
  inRange(a.vertical_m, f.vertical) &&
  (f.snow === null || (a.snow?.value ?? 0) >= f.snow) &&
  (!f.glacier || a.glacier) &&
  f.levels.every((l) => a.good_for.includes(l))

export const activeCount = (f: ProtoFilters): number =>
  [f.high, f.piste[0], f.piste[1], f.vertical[0], f.vertical[1], f.snow].filter((x) => x !== null).length +
  (f.glacier ? 1 : 0) + f.levels.length

// Count of areas falling in each gap between consecutive stops.
export const histogram = (values: (number | null)[], stops: number[]): number[] => {
  const bins = new Array(stops.length - 1).fill(0)
  for (const v of values) {
    if (v === null) continue
    let i = stops.findIndex((s, k) => k > 0 && v < s) - 1
    if (i < 0) i = bins.length - 1
    bins[i]++
  }
  return bins
}

export type SortKey = 'piste' | 'vertical' | 'high' | 'snow' | 'name'

export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'piste', label: 'Piste km' },
  { key: 'vertical', label: 'Vertical' },
  { key: 'high', label: 'Km above altitude' },
  { key: 'snow', label: 'Snow reliability' },
  { key: 'name', label: 'Name' },
]

export const fmt = (n: number): string => n.toLocaleString('en', { maximumFractionDigits: 0 })

const sortValue = (a: ProtoArea, sort: SortKey, altitude: number): number | string => {
  switch (sort) {
    case 'piste': return a.piste_km
    case 'vertical': return a.vertical_m ?? 0
    case 'high': return kmAbove(a, altitude)
    case 'snow': return a.snow?.value ?? 0
    case 'name': return a.name ?? 'zzz'
  }
}

export const sortAreas = (areas: ProtoArea[], sort: SortKey, altitude: number): ProtoArea[] =>
  [...areas].sort((a, b) => {
    const va = sortValue(a, sort, altitude), vb = sortValue(b, sort, altitude)
    return typeof va === 'string' ? va.localeCompare(vb as string) : (vb as number) - (va as number)
  })
