// PROTOTYPE, throwaway. Three ways to pick a use case, switchable via `?variant=`, on the app's one
// page. A use case is a question, one control, a ranking and a colour scale.
import { kmAbove, type Altitude } from '../filters'
import { num } from '../format'
import { landRamp } from '../land'
import type { AreaFeature, AreaProperties } from '../types'

export type April = { cover: number; km: Record<string, number> }
export type UseCaseId = 'size' | 'high' | 'spring' | 'group'
export type Option = { value: string; label: string }
export type Scale = { title: string; colours: readonly string[]; edges: readonly number[]; labels: readonly string[] }
// What a row shows for the ranking: words, and how much of a bar to fill in which colour.
export type Fact = { text: string; share: number; colour: string }
export type Ranking = {
  matches: (p: AreaProperties) => boolean
  value: (p: AreaProperties) => number
  fact: (p: AreaProperties) => Fact
  // Null where the land carries the colour.
  colour: ((p: AreaProperties) => string) | null
  scale: Scale | null
}
export type UseCase = {
  id: UseCaseId
  tab: string
  question: string
  explain: (option: string) => string
  prompt: string
  options: Option[]
  initial: string
  swatch: readonly string[]
  rank: (option: string, april: Record<string, April>) => Ranking
}

const ORANGE = ['#eda74f', '#d9801f', '#b85c08', '#8a3f04', '#542102'] as const
export const TEAL = ['#7fbdb3', '#4d9f97', '#1f7f7e', '#0a5d62', '#033a40'] as const
const PINK = ['#dd93bd', '#c86a9f', '#aa4180', '#822060', '#520b3a'] as const

const pick = (s: Scale, v: number): string => s.colours[s.edges.filter((e) => v >= e).length]!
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
    explain: () => 'Pistes you can ski between without a bus. The darker a resort, the more it has.',
    prompt: 'At least',
    options: [
      { value: '0', label: 'Any' },
      { value: '50', label: '50 km' },
      { value: '100', label: '100 km' },
      { value: '200', label: '200 km' },
    ],
    initial: '0',
    swatch: ORANGE,
    rank: (option) => {
      const scale: Scale = {
        title: 'Km of piste',
        colours: ORANGE,
        edges: [50, 100, 150, 250],
        labels: ['<50', '50', '100', '150', '250+'],
      }
      return {
        matches: (p) => p.piste_km >= +option,
        value: (p) => p.piste_km,
        fact: (p) => ({
          text: `${km(p.piste_km)} km of piste`,
          share: Math.min(1, p.piste_km / 500),
          colour: pick(scale, p.piste_km),
        }),
        colour: (p) => pick(scale, p.piste_km),
        scale,
      }
    },
  },
  {
    id: 'high',
    tab: 'High up',
    question: 'Where can I ski high?',
    explain: (o) => `Coloured land is above ${num(+o)} m. Ranked by how much of the resort is up there, with at least ${MIN_KM_ABOVE[o]} km.`,
    prompt: 'Above',
    options: ['1500', '2000', '2500', '3000'].map((value) => ({ value, label: `${num(+value)} m` })),
    initial: '2000',
    swatch: ['#8fc3e3', '#5b97d3', '#4a63b8', '#4b3594', '#3a1266'],
    rank: (option) => ({
      matches: (p) => kmAbove(p, +option) >= MIN_KM_ABOVE[option]!,
      value: (p) => kmAbove(p, +option) / p.piste_km,
      fact: (p) => ({
        text: `${km(kmAbove(p, +option))} of ${km(p.piste_km)} km above ${num(+option)} m`,
        share: kmAbove(p, +option) / p.piste_km,
        colour: landRamp(+option as Altitude)[0]![1],
      }),
      colour: null,
      scale: null,
    }),
  },
  {
    id: 'spring',
    tab: 'Spring',
    question: 'Where does the snow last into April?',
    explain: (o) =>
      `Ranked by how much of the resort had natural snow at least ${o}% of the time in April, seen by satellite 2010–2019, with at least ${MIN_KM} km. Lifts may close sooner.`,
    prompt: 'Snow in April',
    options: [
      { value: '80', label: '80%+' },
      { value: '90', label: '90%+' },
      { value: '95', label: '95%+' },
    ],
    initial: '95',
    swatch: TEAL,
    rank: (option, april) => {
      const scale: Scale = {
        title: 'How often April had snow',
        colours: TEAL,
        edges: [0.5, 0.8, 0.9, 0.95],
        labels: ['<50%', '50', '80', '90', '95%+'],
      }
      const sure = (p: AreaProperties): number => april[p.id]?.km[option] ?? 0
      const colour = (p: AreaProperties): string => pick(scale, april[p.id]?.cover ?? 0)
      return {
        matches: (p) => sure(p) >= MIN_KM,
        value: (p) => sure(p) / p.piste_km,
        fact: (p) => ({
          text: `${km(sure(p))} of ${km(p.piste_km)} km with April snow`,
          share: sure(p) / p.piste_km,
          colour: colour(p),
        }),
        colour,
        scale,
      }
    },
  },
  {
    id: 'group',
    tab: 'Our group',
    question: 'Where suits the people I ski with?',
    explain: (o) =>
      ({
        easy: 'Ranked by the share of pistes that are green or blue, with at least 40 km of them.',
        mixed: 'Ranked so both halves have plenty: the smaller of easy (green, blue) and harder (red, black) km.',
        hard: 'Ranked by km of black piste.',
      })[o]!,
    prompt: "We're",
    options: [
      { value: 'easy', label: 'Learning' },
      { value: 'mixed', label: 'Mixed' },
      { value: 'hard', label: 'Experts' },
    ],
    initial: 'easy',
    swatch: PINK,
    rank: (option) => {
      const defs: Record<string, { scale: Scale; value: (p: AreaProperties) => number; min: (p: AreaProperties) => boolean; text: (p: AreaProperties) => string; full: number }> = {
        easy: {
          scale: { title: 'Share of easy pistes', colours: PINK, edges: [0.3, 0.45, 0.6, 0.75], labels: ['<30%', '30', '45', '60', '75%+'] },
          value: (p) => easy(p) / p.piste_km,
          min: (p) => easy(p) >= MIN_KM,
          text: (p) => `${Math.round((easy(p) / p.piste_km) * 100)}% easy, ${km(easy(p))} km`,
          full: 1,
        },
        mixed: {
          scale: { title: 'Km for each half of the group', colours: PINK, edges: [20, 40, 60, 100], labels: ['10', '20', '40', '60', '100+'] },
          value: (p) => Math.min(easy(p), hard(p)),
          min: (p) => Math.min(easy(p), hard(p)) >= 10,
          text: (p) => `${km(easy(p))} km easy, ${km(hard(p))} km harder`,
          full: 250,
        },
        hard: {
          scale: { title: 'Km of black piste', colours: PINK, edges: [10, 15, 20, 30], labels: ['5', '10', '15', '20', '30+'] },
          value: (p) => p.piste_km_by_difficulty.black,
          min: (p) => p.piste_km_by_difficulty.black >= 5,
          text: (p) => `${km(p.piste_km_by_difficulty.black)} km of black`,
          full: 60,
        },
      }
      const { scale, value, min, text, full } = defs[option]!
      const colour = (p: AreaProperties): string => pick(scale, value(p))
      return {
        matches: min,
        value,
        fact: (p) => ({ text: text(p), share: Math.min(1, value(p) / full), colour: colour(p) }),
        colour,
        scale,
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
