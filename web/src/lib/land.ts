// The colour of the land by altitude: as dark as the lowlands below the chosen altitude, then blue to white, like snow.
import type { ExpressionSpecification } from 'maplibre-gl'
import type { Altitude } from './filters'

// The basemap's land.
export const LOWLAND = '#303d54'
// Close to it, and thin enough for the basemap's cover and coasts to show through.
export const BELOW = 'rgba(48, 62, 86, 0.4)'

type Stop = readonly [metres: number, colour: string]

// Has a stop at each altitude the filters offer.
const RAMP: readonly Stop[] = [
  [1500, '#566b8f'],
  [2000, '#7489ad'],
  [2500, '#9fb0ca'],
  [3000, '#cdd7e4'],
  [3500, '#f5f7fa'],
]
const PEAKS: Stop = [4300, '#ffffff']

export const landRamp = (altitude: Altitude): readonly Stop[] => RAMP.filter(([metres]) => metres >= altitude)

export const landColour = (altitude: Altitude): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['elevation'],
  // A metre apart, for a hard edge.
  altitude - 1,
  BELOW,
  ...[...landRamp(altitude), PEAKS].flat(),
]
