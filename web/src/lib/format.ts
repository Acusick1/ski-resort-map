import type { AreaProperties, Level } from './types'

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

export const countryName = (code: string): string => regionNames.of(code) ?? code

export const countryNames = (codes: string[]): string => codes.map(countryName).join(', ')

export const LEVEL_LABELS: Record<Level, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  expert: 'Expert',
}

// A number to at most one decimal place.
export const num = (value: number): string => value.toLocaleString('en', { maximumFractionDigits: 1 })

export const withUnit = (text: string, unit: string): string => (unit ? `${text} ${unit}` : text)

export const km = (value: number): string => withUnit(num(value), 'km')

export const DIFFICULTIES = [
  { key: 'green', label: 'Green', colour: '#2e9e4f' },
  { key: 'blue', label: 'Blue', colour: '#2f7de1' },
  { key: 'red', label: 'Red', colour: '#d6372b' },
  { key: 'black', label: 'Black', colour: '#1b2430' },
] as const

export const count = (value: number): string => value.toLocaleString('en')

export const verticalLabel = (metres: number | null): string =>
  metres === null ? 'Vertical unknown' : `${count(metres)} m vertical`

// The piste km with snow in at least 95% of clear April observations, or null for a dataset without it.
export const aprilSnowLabel = (area: AreaProperties): string | null => {
  if (area.april_snow_km === undefined) return null
  if (area.april_snow_km === null) return 'No April snow data'
  return `${num(area.april_snow_km['95'])} of ${km(area.piste_km)} with April snow`
}
