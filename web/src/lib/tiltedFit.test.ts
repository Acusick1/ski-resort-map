import { expect, test } from 'vitest'
import { zoomOutForTilt } from './tiltedFit'

const fit = { box: { width: 800, height: 600 }, available: 800, pitch: 60, distance: 1000 }

test('a flat map keeps the fit', () => {
  expect(zoomOutForTilt({ ...fit, pitch: 0 })).toBe(0)
})

test('zooms out by as much as the near side spills over', () => {
  // 300 px nearer along the ground, 260 px nearer the camera: 1 / (1 - 0.26) times as wide.
  expect(2 ** zoomOutForTilt(fit)).toBeCloseTo(1.351, 2)
})

test('keeps the fit when the near side has room to grow', () => {
  expect(zoomOutForTilt({ ...fit, box: { width: 400, height: 600 } })).toBe(0)
})
