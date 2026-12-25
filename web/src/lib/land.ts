// The colour of the land by altitude: pale below the chosen altitude, then light blue to dark purple.
import type { ExpressionSpecification } from 'maplibre-gl'
import type { Altitude } from './filters'
import { palette } from '../prototype/palettes'

export const BELOW = palette.below
// How that looks over the basemap.
export const BELOW_KEY = palette.belowKey

type Stop = readonly [metres: number, colour: string]

// Has a stop at each altitude the filters offer.
const RAMP: readonly Stop[] = [
  [1500, palette.land[0]],
  [2000, palette.land[1]],
  [2500, palette.land[2]],
  [3000, palette.land[3]],
  [3500, palette.land[4]],
]
// The highest peaks fade towards white.
const PEAKS: Stop = [4300, palette.land[5]]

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
