// The tabs the opening screen leads to. Each but Custom has one setting, which decides which areas are
// listed and drawn, how they rank, and what each row says about it.
import { ALTITUDES, DEFAULT_ALTITUDE, kmAbove, type Altitude } from './filters'
import { count, num } from './format'
import { APRIL_LEVELS, type AprilLevel, type AreaFeature, type AreaProperties } from './types'

export type RankedId = 'size' | 'height' | 'spring' | 'difficulty'
export type TabId = RankedId | 'custom'

export type Option = { value: string; label: string }

export type Ranking = {
  qualifies: (p: AreaProperties) => boolean
  // What ranks it, highest first.
  value: (p: AreaProperties) => number
  // The km that count towards it, for equal values.
  km: (p: AreaProperties) => number
  // Why it ranks where it does.
  fact: (p: AreaProperties) => string
  // How full the row's bar is, from 0 to 1. Null shows the difficulty bar instead.
  share: ((p: AreaProperties) => number) | null
  // How the list is ranked, with the minimum.
  explain: string
  // The difficulties whose pistes stand out, the rest fading. Null draws them all as usual.
  chosen: readonly string[] | null
  // Where the land's colours start, unless they show April snow.
  altitude: Altitude
  // How often April had snow where the land's colours start. Null colours the land by altitude.
  april: AprilLevel | null
  // Whether the map's key shows.
  key: boolean
}

export type RankedTab = {
  id: RankedId
  // On the opening screen, and on the tab.
  name: string
  label: string
  options: Option[]
  initial: string
  rank: (setting: string) => Ranking
}

// A share of the area's pistes. Rounded bands can add up to more than its piste km.
const shareOf = (part: number, p: AreaProperties): number => (p.piste_km > 0 ? Math.min(1, part / p.piste_km) : 0)

// Whole km, or one decimal for a short distance.
const kmText = (value: number): string => (value >= 10 ? count(Math.round(value)) : num(value))

const easy = (p: AreaProperties): number => p.piste_km_by_difficulty.green + p.piste_km_by_difficulty.blue
const harder = (p: AreaProperties): number => p.piste_km_by_difficulty.red + p.piste_km_by_difficulty.black
const black = (p: AreaProperties): number => p.piste_km_by_difficulty.black
// The smaller of the two halves of an even mix.
const balance = (p: AreaProperties): number => Math.min(easy(p), harder(p))

const plain = { share: null, chosen: null, altitude: DEFAULT_ALTITUDE, april: null, key: false } as const

const SIZES = ['any', '50', '100', '200'] as const

// At 3,000 m, 20 km above leaves only Zermatt.
const heightMinimum = (altitude: Altitude): number => (altitude === 3000 ? 5 : 20)

const DEFAULT_APRIL_LEVEL: AprilLevel = 95
const SPRING_KM = 20

type Difficulty = 'easy' | 'mix' | 'black'

// The least km of what each ranks by.
const EASY_KM = 40
const MIX_KM = 10
const BLACK_KM = 5

const DIFFICULTY_RANKINGS: Record<Difficulty, Omit<Ranking, 'share' | 'altitude' | 'april' | 'key'>> = {
  easy: {
    qualifies: (p) => easy(p) >= EASY_KM,
    value: (p) => shareOf(easy(p), p),
    km: easy,
    fact: (p) => `${kmText(easy(p))} of ${kmText(p.piste_km)} km green or blue`,
    explain: `Ranked by the share of piste that is green or blue, with at least ${EASY_KM} km of it.`,
    chosen: ['green', 'blue'],
  },
  mix: {
    qualifies: (p) => balance(p) >= MIX_KM,
    value: balance,
    km: balance,
    fact: (p) => `${kmText(easy(p))} km easy, ${kmText(harder(p))} km harder`,
    explain:
      `Ranked by the smaller of easy (green, blue) and harder (red, black) km, with at least ${MIX_KM} km of each.`,
    chosen: null,
  },
  black: {
    qualifies: (p) => black(p) >= BLACK_KM,
    value: black,
    km: black,
    fact: (p) => `${kmText(black(p))} km black`,
    explain: `Ranked by km of black piste, with at least ${BLACK_KM} km.`,
    chosen: ['black'],
  },
}

export const RANKED_TABS: RankedTab[] = [
  {
    id: 'size',
    name: 'Resort size',
    label: 'Size',
    options: SIZES.map((value) => ({ value, label: value === 'any' ? 'Any' : `${value} km+` })),
    initial: 'any',
    rank: (setting) => {
      const minimum = setting === 'any' ? 0 : Number(setting)
      return {
        ...plain,
        qualifies: (p) => p.piste_km >= minimum,
        value: (p) => p.piste_km,
        km: (p) => p.piste_km,
        fact: (p) => `${kmText(p.piste_km)} km of piste`,
        explain: minimum === 0 ? 'Ranked by km of piste.' : `Ranked by km of piste, with at least ${minimum} km.`,
      }
    },
  },
  {
    id: 'height',
    name: 'Resort height',
    label: 'Height',
    options: ALTITUDES.map((a) => ({ value: String(a), label: `${count(a)} m+` })),
    initial: String(DEFAULT_ALTITUDE),
    rank: (setting) => {
      const altitude = ALTITUDES.find((a) => String(a) === setting) ?? DEFAULT_ALTITUDE
      const minimum = heightMinimum(altitude)
      const above = (p: AreaProperties): number => kmAbove(p, altitude)
      const share = (p: AreaProperties): number => shareOf(above(p), p)
      return {
        qualifies: (p) => above(p) >= minimum,
        value: share,
        km: above,
        fact: (p) => `${kmText(above(p))} of ${kmText(p.piste_km)} km above ${count(altitude)} m`,
        share,
        explain: `Ranked by the share of piste above ${count(altitude)} m, with at least ${minimum} km above it.`,
        chosen: null,
        altitude,
        april: null,
        key: true,
      }
    },
  },
  {
    id: 'spring',
    name: 'Spring snow',
    label: 'Spring snow',
    options: APRIL_LEVELS.map((l) => ({ value: String(l), label: `${l}%+` })),
    initial: String(DEFAULT_APRIL_LEVEL),
    rank: (setting) => {
      const level = APRIL_LEVELS.find((l) => String(l) === setting) ?? DEFAULT_APRIL_LEVEL
      const snowy = (p: AreaProperties): number => p.april_snow_km?.[level] ?? 0
      const share = (p: AreaProperties): number => shareOf(snowy(p), p)
      return {
        ...plain,
        qualifies: (p) => snowy(p) >= SPRING_KM,
        value: share,
        km: snowy,
        fact: (p) => `${kmText(snowy(p))} of ${kmText(p.piste_km)} km with April snow ${level}%+`,
        share,
        explain:
          `Ranked by the share of piste with snow at least ${level}% of the time in April, ` +
          `with at least ${SPRING_KM} km of it. Lifts may close sooner.`,
        april: level,
        key: true,
      }
    },
  },
  {
    id: 'difficulty',
    name: 'Piste difficulty',
    label: 'Difficulty',
    options: [
      { value: 'easy', label: 'Mostly easy' },
      { value: 'mix', label: 'Even mix' },
      { value: 'black', label: 'Most black' },
    ],
    initial: 'easy',
    rank: (setting) => ({ ...plain, ...DIFFICULTY_RANKINGS[setting as Difficulty] }),
  },
]

export const CUSTOM = {
  id: 'custom',
  name: 'Custom',
  label: 'Custom',
  explain: 'Combine filters for altitude, size, level, snow and country yourself.',
} as const

export const TAB_IDS: readonly TabId[] = [...RANKED_TABS.map((t) => t.id), CUSTOM.id]

export const rankedTab = (id: TabId): RankedTab | undefined => RANKED_TABS.find((t) => t.id === id)

// A tab and its setting; Custom's setting is its filters, kept elsewhere.
export type Tab = { id: TabId; setting: string }

export const startTab = (id: TabId): Tab => ({ id, setting: rankedTab(id)?.initial ?? '' })

// An unknown setting is the tab's starting one.
export const parseTab = (id: string | null, setting: string | null): Tab | null => {
  const found = TAB_IDS.find((t) => t === id)
  if (found === undefined) return null
  const options = rankedTab(found)?.options
  return options?.some((o) => o.value === setting) ? { id: found, setting: setting! } : startTab(found)
}

export const rankingOf = (tab: Tab | null): Ranking | null => {
  const def = tab && rankedTab(tab.id)
  return def ? def.rank(tab.setting) : null
}

// Equal values go by qualifying km, then by size, then by id, so the order is stable.
export const rankAreas = (features: AreaFeature[], r: Ranking): AreaFeature[] =>
  features
    .filter((f) => r.qualifies(f.properties))
    .sort((a, b) => {
      const [pa, pb] = [a.properties, b.properties]
      return r.value(pb) - r.value(pa) || r.km(pb) - r.km(pa) || pb.piste_km - pa.piste_km || pa.id.localeCompare(pb.id)
    })
