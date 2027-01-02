// The colour of the land by altitude, or by how often April had snow: as dark as the lowlands below the
// chosen level, then blue to white, like snow.
import type { ExpressionSpecification } from 'maplibre-gl'
import type { Altitude } from './filters'
import type { AprilLevel } from './types'

// The basemap's land.
export const LOWLAND = '#303d54'
// Close to it, and thin enough for the basemap's cover and coasts to show through.
export const BELOW = 'rgba(48, 62, 86, 0.4)'

export type Stop = readonly [value: number, colour: string]

// Has a stop at each altitude the filters offer, in metres.
const RAMP: readonly Stop[] = [
  [1500, '#566b8f'],
  [2000, '#7489ad'],
  [2500, '#9fb0ca'],
  [3000, '#cdd7e4'],
  [3500, '#f5f7fa'],
]
const PEAKS: Stop = [4300, '#ffffff']

export const landRamp = (altitude: Altitude): readonly Stop[] => RAMP.filter(([metres]) => metres >= altitude)

// The same colours by percentage, with a stop at each level the Spring snow tab offers.
const APRIL_RAMP: readonly Stop[] = [
  [80, '#7489ad'],
  [90, '#9fb0ca'],
  [95, '#cdd7e4'],
  [100, '#ffffff'],
]

export const aprilRamp = (level: AprilLevel): readonly Stop[] => APRIL_RAMP.filter(([percent]) => percent >= level)

// The stops' values are in metres, as the map takes them.
const relief = (stops: readonly Stop[]): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['elevation'],
  // A metre apart, for a hard edge.
  stops[0]![0] - 1,
  BELOW,
  ...stops.flat(),
]

export const landColour = (altitude: Altitude): ExpressionSpecification => relief([...landRamp(altitude), PEAKS])

// The April tiles hold ten times the percentage, as if it were metres.
const METRES_PER_PERCENT = 10

export const aprilColour = (level: AprilLevel): ExpressionSpecification =>
  relief(aprilRamp(level).map(([percent, colour]) => [percent * METRES_PER_PERCENT, colour] as const))
