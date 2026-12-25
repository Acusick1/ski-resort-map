// PROTOTYPE, throwaway. Three ways to pick a use case, switchable via `?variant=`, on the app's one
// page. A use case is a question, one control and a ranking. As #66 decided, areas are only ever white,
// so what a use case changes on the map is which areas show, the land's colour, and which pistes fade.
import type { ExpressionSpecification } from 'maplibre-gl'
import { kmAbove } from '../filters'
import { num } from '../format'
import { BELOW } from '../land'
import type { AreaFeature, AreaProperties } from '../types'

export type April = { cover: number; km: Record<string, number> }
export type UseCaseId = 'size' | 'high' | 'spring' | 'group'
export type Option = { value: string; label: string }
// What a row shows for the ranking: words, and how much of a bar to fill.
export type Fact = { text: string; share: number }
export type Ranking = {
  matches: (p: AreaProperties) => boolean
  value: (p: AreaProperties) => number
  fact: (p: AreaProperties) => Fact
  // Shows the mix of pistes instead of the bar.
  byDifficulty?: boolean
  // Pistes to fade close up.
  faded?: string[]
}
export type UseCase = {
  id: UseCaseId
  tab: string
  question: string
  explain: (option: string) => string
  prompt: string
  options: Option[]
  initial: string
  rank: (option: string, april: Record<string, April>) => Ranking
}

// The land's own colours, from dark to white, by the percentage of April with snow. A stop for each option.
const APRIL_RAMP: readonly (readonly [percent: number, colour: string])[] = [
  [80, '#7489ad'],
  [90, '#9fb0ca'],
  [95, '#cdd7e4'],
  [100, '#ffffff'],
]
export const aprilRamp = (from: number) => APRIL_RAMP.filter(([percent]) => percent >= from)
// The tiles hold ten times the percentage, as metres.
export const aprilColour = (from: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['elevation'],
  from * 10 - 1,
  BELOW,
  ...aprilRamp(from).flatMap(([percent, colour]) => [percent * 10, colour]),
]

const easy = (p: AreaProperties): number => p.piste_km_by_difficulty.green + p.piste_km_by_difficulty.blue
const hard = (p: AreaProperties): number => p.piste_km_by_difficulty.red + p.piste_km_by_difficulty.black
const km = (v: number): string => (v >= 10 ? String(Math.round(v)) : num(v))

// Ranking by share finds more than the giants again, but needs a least size, or a village tow wins.
const MIN_KM = 40
const MIN_KM_ABOVE: Record<string, number> = { 1500: 40, 2000: 40, 2500: 20, 3000: 5 }

export const USE_CASES: UseCase[] = [
  {
    id: 'size',
    tab: 'Biggest',
    question: 'Where can I cover the most ground?',
    explain: () => 'Pistes you can ski between without a bus. Larger resorts keep their marker and name first.',
    prompt: 'At least',
    options: [
      { value: '0', label: 'Any' },
      { value: '50', label: '50 km' },
      { value: '100', label: '100 km' },
      { value: '200', label: '200 km' },
    ],
    initial: '0',
    rank: (option) => {
      return {
        matches: (p) => p.piste_km >= +option,
        value: (p) => p.piste_km,
        fact: (p) => ({
          text: `${km(p.piste_km)} km of piste`,
          share: Math.min(1, p.piste_km / 500),
        }),
      }
    },
  },
  {
    id: 'high',
    tab: 'High up',
    question: 'Where can I ski high?',
    explain: (o) => `Lighter land is above ${num(+o)} m, up to white. Ranked by how much of the resort is up there, with at least ${MIN_KM_ABOVE[o]} km.`,
    prompt: 'Above',
    options: ['1500', '2000', '2500', '3000'].map((value) => ({ value, label: `${num(+value)} m` })),
    initial: '2000',
    rank: (option) => ({
      matches: (p) => kmAbove(p, +option) >= MIN_KM_ABOVE[option]!,
      value: (p) => kmAbove(p, +option) / p.piste_km,
      fact: (p) => ({
        text: `${km(kmAbove(p, +option))} of ${km(p.piste_km)} km above ${num(+option)} m`,
        share: kmAbove(p, +option) / p.piste_km,
      }),
    }),
  },
  {
    id: 'spring',
    tab: 'Spring',
    question: 'Where does the snow last into April?',
    explain: (o) =>
      `Lighter land had snow in April more often, up to white for always. Ranked by how much of the resort had natural snow at least ${o}% of the time in April, seen by satellite 2010–2019, with at least ${MIN_KM} km. Lifts may close sooner.`,
    prompt: 'Snow in April',
    options: [
      { value: '80', label: '80%+' },
      { value: '90', label: '90%+' },
      { value: '95', label: '95%+' },
    ],
    initial: '95',
    rank: (option, april) => {
      const sure = (p: AreaProperties): number => april[p.id]?.km[option] ?? 0
      return {
        matches: (p) => sure(p) >= MIN_KM,
        value: (p) => sure(p) / p.piste_km,
        fact: (p) => ({
          text: `${km(sure(p))} of ${km(p.piste_km)} km with April snow`,
          share: sure(p) / p.piste_km,
        }),
      }
    },
  },
  {
    id: 'group',
    tab: 'Our group',
    question: 'Where suits the people I ski with?',
    explain: (o) =>
      ({
        easy: 'Ranked by the share of pistes that are green or blue, with at least 40 km of them. Red and black pistes fade close up.',
        mixed: 'Ranked so both halves have plenty: the smaller of easy (green, blue) and harder (red, black) km.',
        hard: 'Ranked by km of black piste. Other pistes fade close up.',
      })[o]!,
    prompt: "We're",
    options: [
      { value: 'easy', label: 'Learning' },
      { value: 'mixed', label: 'Mixed' },
      { value: 'hard', label: 'Experts' },
    ],
    initial: 'easy',
    rank: (option) => {
      const defs: Record<string, { value: (p: AreaProperties) => number; min: (p: AreaProperties) => boolean; text: (p: AreaProperties) => string; full: number }> = {
        easy: {
          value: (p) => easy(p) / p.piste_km,
          min: (p) => easy(p) >= MIN_KM,
          text: (p) => `${Math.round((easy(p) / p.piste_km) * 100)}% easy, ${km(easy(p))} km`,
          full: 1,
        },
        mixed: {
          value: (p) => Math.min(easy(p), hard(p)),
          min: (p) => Math.min(easy(p), hard(p)) >= 10,
          text: (p) => `${km(easy(p))} km easy, ${km(hard(p))} km harder`,
          full: 250,
        },
        hard: {
          value: (p) => p.piste_km_by_difficulty.black,
          min: (p) => p.piste_km_by_difficulty.black >= 5,
          text: (p) => `${km(p.piste_km_by_difficulty.black)} km of black`,
          full: 60,
        },
      }
      const { value, min, text, full } = defs[option]!
      return {
        matches: min,
        value,
        fact: (p) => ({ text: text(p), share: Math.min(1, value(p) / full) }),
        byDifficulty: true,
        faded: { easy: ['red', 'black'], mixed: [], hard: ['green', 'blue', 'red'] }[option]!,
      }
    },
  },
]

export const useCase = (id: UseCaseId): UseCase => USE_CASES.find((u) => u.id === id)!

export const top = (features: AreaFeature[], r: Ranking, n: number): AreaFeature[] =>
  features
    .filter((f) => r.matches(f.properties))
    .sort((a, b) => r.value(b.properties) - r.value(a.properties))
    .slice(0, n)

export const loadApril = async (): Promise<Record<string, April>> => {
  const response = await fetch(`${import.meta.env.BASE_URL}data/prototype-april.json`)
  return response.ok ? ((await response.json()) as Record<string, April>) : {}
}

export type VariantId = 'A' | 'B' | 'C'
export const VARIANTS: Record<VariantId, string> = {
  A: 'Tabs in the panel',
  B: 'Buttons on the map',
  C: 'Start with a question',
}
