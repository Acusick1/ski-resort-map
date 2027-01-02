import { expect, test } from 'vitest'
import { ALTITUDES } from './filters'
import { aprilColour, aprilRamp, BELOW, landColour, landRamp } from './land'
import { APRIL_LEVELS } from './types'

test('every altitude the filters offer starts the ramp at its own colour', () => {
  for (const altitude of ALTITUDES) expect(landRamp(altitude)[0]![0]).toBe(altitude)
})

test('the land is veiled up to the altitude and coloured from it', () => {
  expect(landColour(2500).slice(3, 7)).toEqual([2499, BELOW, ...landRamp(2500)[0]!])
})

test('every April level starts the ramp at its own colour, in the tiles’ tenths of a percent', () => {
  for (const level of APRIL_LEVELS) expect(aprilRamp(level)[0]![0]).toBe(level)
  expect(aprilColour(90).slice(3, 7)).toEqual([899, BELOW, 900, aprilRamp(90)[0]![1]])
})

test('elevations ascend, as the map requires', () => {
  for (const colour of [...ALTITUDES.map(landColour), ...APRIL_LEVELS.map(aprilColour)]) {
    const metres = colour.slice(3).filter((v): v is number => typeof v === 'number')
    expect(metres).toEqual(metres.toSorted((a, b) => a - b))
  }
})
