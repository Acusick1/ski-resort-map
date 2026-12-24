import { describe, expect, it } from 'vitest'
import { altitudeProfile } from './profile'

describe('altitudeProfile', () => {
  it('lists bands from the top down, marking those at or above the altitude', () => {
    const bands = { '1000': 2, '1500': 33.5, '2000': 39.5, '2500': 5 }
    expect(altitudeProfile(bands, 2000)).toEqual([
      { floor: 2500, km: 5, above: true },
      { floor: 2000, km: 39.5, above: true },
      { floor: 1500, km: 33.5, above: false },
      { floor: 1000, km: 2, above: false },
    ])
  })

  it('shows the empty bands between the lowest and highest piste', () => {
    expect(altitudeProfile({ '2000': 2, '1000': 1 }, 3000)).toEqual([
      { floor: 2000, km: 2, above: false },
      { floor: 1500, km: 0, above: false },
      { floor: 1000, km: 1, above: false },
    ])
  })

  it('is empty for an area without banded pistes', () => {
    expect(altitudeProfile({}, 2000)).toEqual([])
  })
})
