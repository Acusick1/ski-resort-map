import { describe, expect, it } from 'vitest'
import { nearestSnap, nextSnap, snapHeights } from './sheet'

describe('snapHeights', () => {
  it('gives a fixed peek, half the screen, and 92% of it', () => {
    expect(snapHeights(812)).toEqual({ peek: 176, half: 406, full: 747 })
  })

  it('keeps the heights in order on a very short screen', () => {
    expect(snapHeights(300)).toEqual({ peek: 176, half: 176, full: 276 })
  })
})

describe('nearestSnap', () => {
  const heights = snapHeights(812)

  it.each([
    [0, 'peek'],
    [290, 'peek'],
    [292, 'half'],
    [576, 'half'],
    [577, 'full'],
    [812, 'full'],
  ] as const)('%i px snaps to %s', (height, snap) => {
    expect(nearestSnap(height, heights)).toBe(snap)
  })
})

describe('nextSnap', () => {
  it('cycles peek, half, full', () => {
    expect([nextSnap('peek'), nextSnap('half'), nextSnap('full')]).toEqual(['half', 'full', 'peek'])
  })
})
