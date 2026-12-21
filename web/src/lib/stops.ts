// Slider tracks step through "nice" stops so skewed data still spreads along them.
import type { Range } from './filters'

const MANTISSAS = [1, 1.5, 2, 3, 5, 7.5]

// The stop sequence 0, then 1, 1.5, 2, 3, 5, 7.5 times powers of ten.
const niceAtOrAbove = (x: number): number => {
  let p = 10 ** Math.floor(Math.log10(x))
  for (;;) {
    for (const m of MANTISSAS) if (m * p >= x - 1e-9) return m * p
    p *= 10
  }
}

// How finely the low end is split, as a fraction of the largest value.
const FINEST = 1 / 200

// Stops from 0 to the first nice value at or above the largest value.
export const niceStops = (values: (number | null)[]): number[] => {
  const known = values.filter((v): v is number => v !== null && v > 0)
  if (known.length === 0) return [0, 1]
  const max = Math.max(...known)
  const stops = [0]
  let s = niceAtOrAbove(Math.max(Math.min(...known), max * FINEST))
  while (s < max) {
    stops.push(s)
    s = niceAtOrAbove(s * 1.0001)
  }
  stops.push(s)
  return stops
}

// Counts per gap between consecutive stops; the last gap includes its upper stop.
export const histogram = (values: (number | null)[], stops: number[]): number[] => {
  const bins = new Array<number>(Math.max(0, stops.length - 1)).fill(0)
  for (const v of values) {
    if (v === null || v < stops[0] || v > stops[stops.length - 1]) continue
    const i = stops.findIndex((s, k) => k > 0 && v < s)
    bins[i === -1 ? bins.length - 1 : i - 1]++
  }
  return bins
}

// Handle positions are stop indices; a bound between stops sits at the stop below (min) or above (max).
export const handlePositions = ({ min, max }: Range, stops: number[]): [number, number] => {
  const last = stops.length - 1
  const lo = min === null ? 0 : Math.min(last - 1, Math.max(0, stops.findLastIndex((s) => s <= min)))
  const above = max === null ? last : stops.findIndex((s) => s >= max)
  const hi = above === -1 ? last : Math.max(lo + 1, above)
  return [lo, hi]
}

// A handle at the end of the track means no bound.
export const boundAt = (bound: 'min' | 'max', index: number, stops: number[]): number | null =>
  (bound === 'min' ? index <= 0 : index >= stops.length - 1) ? null : stops[index]

// A Min/Max box takes any number; an empty or invalid box means no bound.
export const boundFromBox = (raw: string): number | null => {
  if (raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

const fmt = (n: number): string => n.toLocaleString('en', { maximumFractionDigits: 1 })

// The selection as values: an open end shows the data's own extreme.
export const rangeLabel = ({ min, max }: Range, values: (number | null)[], unit: string): string => {
  const known = values.filter((v): v is number => v !== null)
  const lo = min ?? (known.length ? Math.floor(Math.min(...known)) : 0)
  const hi = max ?? (known.length ? Math.ceil(Math.max(...known)) : 0)
  const text = lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`
  return unit ? `${text} ${unit}` : text
}
