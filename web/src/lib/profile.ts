import type { PisteKmByBand } from './types'

// The pipeline's `altitude_band_m` in pipeline/config.toml; the data carries band floors only.
export const ALTITUDE_BAND_M = 250

export type ProfileBand = { floor: number; km: number; above: boolean }

// Piste km per band, summit first, including empty bands between the lowest and highest piste.
// A band counts as above the altitude as `kmAbove` counts it: when its floor is at or above it.
export const altitudeProfile = (bands: PisteKmByBand, altitude: number): ProfileBand[] => {
  const floors = Object.keys(bands).map(Number)
  if (floors.length === 0) return []
  const rows: ProfileBand[] = []
  for (let floor = Math.max(...floors); floor >= Math.min(...floors); floor -= ALTITUDE_BAND_M) {
    rows.push({ floor, km: bands[String(floor)] ?? 0, above: floor >= altitude })
  }
  return rows
}
