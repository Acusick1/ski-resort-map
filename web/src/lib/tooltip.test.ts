import { describe, expect, it } from 'vitest'
import { placeTooltip } from './tooltip'

// A 1000 × 700 map with a panel over its left 400 px.
const visible = { left: 400, top: 0, right: 1000, bottom: 700 }
const size = { width: 240, height: 100 }

describe('placeTooltip', () => {
  it('sits centred above the pin, clear of it', () => {
    expect(placeTooltip({ x: 700, y: 400, radius: 17 }, size, visible)).toEqual({ left: 580, top: 274 })
  })

  it('sits closer to a smaller pin', () => {
    expect(placeTooltip({ x: 700, y: 400, radius: 2 }, size, visible)?.top).toBe(289)
  })

  it('goes below a pin near the top', () => {
    expect(placeTooltip({ x: 700, y: 100, radius: 17 }, size, visible)).toEqual({ left: 580, top: 126 })
  })

  it('stays off the panel and the edges', () => {
    expect(placeTooltip({ x: 410, y: 400, radius: 17 }, size, visible)?.left).toBe(408)
    expect(placeTooltip({ x: 995, y: 400, radius: 17 }, size, visible)?.left).toBe(752)
  })

  it('stays above the bottom edge when neither side has room', () => {
    expect(placeTooltip({ x: 700, y: 60, radius: 17 }, size, { ...visible, bottom: 160 })?.top).toBe(52)
  })

  it('has no place for a pin that is off screen or under the panel', () => {
    expect(placeTooltip({ x: 390, y: 400, radius: 17 }, size, visible)).toBeNull()
    expect(placeTooltip({ x: 700, y: 710, radius: 17 }, size, visible)).toBeNull()
  })
})
