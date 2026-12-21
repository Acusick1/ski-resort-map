import { describe, expect, it } from 'vitest'
import { altitudeProfile } from './profile'

describe('altitudeProfile', () => {
  it('lists bands from the top down, marking those at or above the altitude', () => {
    const bands = { '1250': 2, '1500': 12.5, '1750': 21, '2000': 24.5, '2250': 15, '2500': 5 }
    expect(altitudeProfile(bands, 2000)).toEqual([
      { floor: 2500, km: 5, above: true },
      { floor: 2250, km: 15, above: true },
      { floor: 2000, km: 24.5, above: true },
      { floor: 1750, km: 21, above: false },
      { floor: 1500, km: 12.5, above: false },
      { floor: 1250, km: 2, above: false },
    ])
  })

  it('shows the empty bands between the lowest and highest piste', () => {
    expect(altitudeProfile({ '1500': 2, '1000': 1 }, 3000)).toEqual([
      { floor: 1500, km: 2, above: false },
      { floor: 1250, km: 0, above: false },
      { floor: 1000, km: 1, above: false },
    ])
  })

  it('is empty for an area without banded pistes', () => {
    expect(altitudeProfile({}, 2000)).toEqual([])
  })
})
