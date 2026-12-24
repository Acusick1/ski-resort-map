// The colour of the land by altitude: pale below the chosen altitude, then light blue to dark purple.
import type { ExpressionSpecification } from 'maplibre-gl'
import type { Altitude } from './filters'

export const BELOW = 'rgba(255, 255, 255, 0.45)'
// How that looks over the basemap.
export const BELOW_KEY = '#d5d9dc'

type Stop = readonly [metres: number, colour: string]

// Has a stop at each altitude the filters offer.
const RAMP: readonly Stop[] = [
  [1500, '#8fc3e3'],
  [2000, '#5b97d3'],
  [2500, '#4a63b8'],
  [3000, '#4b3594'],
  [3500, '#3a1266'],
]
// The highest peaks fade towards white.
const PEAKS: Stop = [4300, '#f4effa']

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
