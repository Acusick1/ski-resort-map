import { expect, test } from 'vitest'
import { ALTITUDES } from './filters'
import { BELOW, landColour, landRamp } from './land'

test('every altitude the filters offer starts the ramp at its own colour', () => {
  for (const altitude of ALTITUDES) expect(landRamp(altitude)[0]![0]).toBe(altitude)
})

test('the land is veiled up to the altitude and coloured from it', () => {
  expect(landColour(2500).slice(3, 7)).toEqual([2499, BELOW, ...landRamp(2500)[0]!])
})

test('elevations ascend, as the map requires', () => {
  for (const altitude of ALTITUDES) {
    const metres = landColour(altitude).slice(3).filter((v): v is number => typeof v === 'number')
    expect(metres).toEqual(metres.toSorted((a, b) => a - b))
  }
})
