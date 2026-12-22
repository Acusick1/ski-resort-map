import { describe, expect, it } from 'vitest'
import {
  binSelected,
  boundAt,
  boundFromBox,
  handlePositions,
  histogram,
  niceStops,
  rangeLabel,
} from './stops'

describe('niceStops', () => {
  it('steps non-linearly from 0 to a nice value at or above the largest', () => {
    expect(niceStops([1.2, 12, 160.5, 515])).toEqual([
      0, 3, 5, 7.5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750,
    ])
  })

  it('starts from the smallest value when it is coarser than the finest step', () => {
    expect(niceStops([20, 80, 112])).toEqual([0, 20, 30, 50, 75, 100, 150])
  })

  it('has no floating-point noise in small stops', () => {
    expect(niceStops([0.1, 0.5])).toEqual([0, 0.1, 0.15, 0.2, 0.3, 0.5])
  })

  it('ends exactly on a nice largest value', () => {
    expect(niceStops([10, 100]).at(-1)).toBe(100)
  })

  it('ignores unknown and zero values, and has a track without data', () => {
    expect(niceStops([null, 0, 5])).toEqual([0, 5])
    expect(niceStops([null])).toEqual([0, 1])
  })
})

describe('histogram', () => {
  it('counts each value in the gap it falls in, the top stop in the last gap', () => {
    expect(histogram([0, 4, 5, 9, 10, 20, null], [0, 5, 10, 20])).toEqual([2, 2, 2])
  })
})

describe('handlePositions', () => {
  const stops = [0, 5, 10, 20, 50]

  it('puts open bounds on the track ends', () => {
    expect(handlePositions({ min: null, max: null }, stops)).toEqual([0, 4])
  })

  it('places bounds on stops', () => {
    expect(handlePositions({ min: 10, max: 20 }, stops)).toEqual([2, 3])
  })

  it('places a bound between stops on the stop below (min) or above (max)', () => {
    expect(handlePositions({ min: 12, max: 13 }, stops)).toEqual([2, 3])
  })

  it('keeps out-of-track bounds on the track, with the handles apart', () => {
    expect(handlePositions({ min: 900, max: null }, stops)).toEqual([3, 4])
    expect(handlePositions({ min: -5, max: 2 }, stops)).toEqual([0, 1])
    expect(handlePositions({ min: null, max: 900 }, stops)).toEqual([0, 4])
  })
})

describe('binSelected', () => {
  const stops = [0, 5, 10, 20]
  const on = (min: number | null, max: number | null) =>
    [0, 1, 2].filter((i) => binSelected(i, { min, max }, stops))

  it('highlights every gap without bounds', () => {
    expect(on(null, null)).toEqual([0, 1, 2])
  })

  it('highlights the gaps from a bound on a stop', () => {
    expect(on(5, null)).toEqual([1, 2])
    expect(on(null, 10)).toEqual([0, 1])
  })

  it('leaves out the gaps below a minimum between stops', () => {
    expect(on(0.5, null)).toEqual([0, 1, 2])
    expect(on(7, 12)).toEqual([1, 2])
    expect(on(20, null)).toEqual([2])
  })
})

describe('boundAt', () => {
  it('maps a handle at its end to no bound, otherwise to the stop', () => {
    const stops = [0, 5, 10]
    expect(boundAt('min', 0, stops)).toBeNull()
    expect(boundAt('min', 1, stops)).toBe(5)
    expect(boundAt('max', 2, stops)).toBeNull()
    expect(boundAt('max', 1, stops)).toBe(5)
  })
})

describe('boundFromBox', () => {
  it('takes any number, not just stops', () => {
    expect(boundFromBox('37')).toBe(37)
    expect(boundFromBox(' 12.5 ')).toBe(12.5)
  })

  it('treats empty or invalid input as no bound', () => {
    expect(boundFromBox('')).toBeNull()
    expect(boundFromBox('  ')).toBeNull()
    expect(boundFromBox('abc')).toBeNull()
  })
})

describe('rangeLabel', () => {
  const values = [10.4, 80, 514.6, null]

  it('shows the data extent for open bounds, never "Any"', () => {
    expect(rangeLabel({ min: null, max: null }, values, 'km')).toBe('10–515 km')
  })

  it('shows the chosen bounds', () => {
    expect(rangeLabel({ min: 37, max: null }, values, 'km')).toBe('37–515 km')
    expect(rangeLabel({ min: null, max: 120.5 }, values, 'km')).toBe('10–120.5 km')
    expect(rangeLabel({ min: 3, max: 3 }, [1, 5], '')).toBe('3')
  })
})
