import { describe, expect, it } from 'vitest'
import { outlineBounds } from './outlines'

describe('outlineBounds', () => {
  it('bounds a polygon', () => {
    const polygon: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [10.27, 47.079],
          [10.33, 47.079],
          [10.33, 47.121],
          [10.27, 47.079],
        ],
      ],
    }
    expect(outlineBounds(polygon)).toEqual([
      [10.27, 47.079],
      [10.33, 47.121],
    ])
  })

  it('bounds every part of a multipolygon', () => {
    const square = (w: number, s: number, e: number, n: number) => [
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ]
    const multi: GeoJSON.MultiPolygon = {
      type: 'MultiPolygon',
      coordinates: [square(10.16, 47.105, 10.24, 47.155), square(10.105, 47.13, 10.135, 47.15)],
    }
    expect(outlineBounds(multi)).toEqual([
      [10.105, 47.105],
      [10.24, 47.155],
    ])
  })
})
