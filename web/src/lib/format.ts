import type { Level } from './types'

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

export const countryName = (code: string): string => regionNames.of(code) ?? code

export const LEVEL_LABELS: Record<Level, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  expert: 'Expert',
}

export const km = (value: number): string =>
  `${value.toLocaleString('en', { maximumFractionDigits: 1 })} km`
