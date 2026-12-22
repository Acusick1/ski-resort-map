// Slider tracks step through "nice" stops so skewed data still spreads along them.
import type { Range } from './filters'
import { num, withUnit } from './format'

const MANTISSAS = [1, 1.5, 2, 3, 5, 7.5]

// The stop sequence 0, then 1, 1.5, 2, 3, 5, 7.5 times powers of ten.
const niceAtOrAbove = (x: number): number => {
  let p = 10 ** Math.floor(Math.log10(x))
  for (;;) {
    for (const m of MANTISSAS) {
      // Rounds away floating-point noise, such as 3 × 0.1 = 0.30000000000000004.
      const stop = Number((m * p).toPrecision(2))
      if (stop >= x - 1e-9) return stop
    }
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

// Whether gap `i` holds any value inside the bounds; the last gap includes its upper stop.
// A max on a stop leaves out the gap that starts there, as the handle sits at that gap's left edge.
export const binSelected = (i: number, { min, max }: Range, stops: number[]): boolean => {
  const upper = stops[i + 1]
  const last = i === stops.length - 2
  return (min === null || (last ? upper >= min : upper > min)) && (max === null || stops[i] < max)
}

// The data's extent in whole units, rounded outwards.
export const dataExtent = (values: (number | null)[]): { min: number; max: number } => {
  const known = values.filter((v): v is number => v !== null)
  return known.length
    ? { min: Math.floor(Math.min(...known)), max: Math.ceil(Math.max(...known)) }
    : { min: 0, max: 0 }
}

// The selection as values: an open end shows the data's own extreme.
export const rangeLabel = ({ min, max }: Range, values: (number | null)[], unit: string): string => {
  const extent = dataExtent(values)
  const lo = min ?? extent.min
  const hi = max ?? extent.max
  return withUnit(lo === hi ? num(lo) : `${num(lo)}–${num(hi)}`, unit)
}
