// PROTOTYPE - throwaway. Which altitude visual is on, kept in `?variant=`.
export const VARIANTS = [
  { key: '0', name: 'Today' },
  { key: 'A', name: 'Altitude wash' },
  { key: 'B', name: 'Pins within pins' },
  { key: 'C', name: '3D terrain' },
  { key: 'D', name: 'Altitude towers' },
] as const
export type VariantKey = (typeof VARIANTS)[number]['key']

const raw = new URLSearchParams(location.search).get('variant')
export const proto = $state({
  variant: (VARIANTS.find((v) => v.key === raw)?.key ?? 'C') as VariantKey,
  pistes: 'altitude' as 'altitude' | 'difficulty',
  exaggeration: 1.3,
})

// Light to dark with altitude.
export const RAMP: readonly (readonly [number, string])[] = [
  [1000, '#c9e4f2'],
  [1500, '#8fc3e3'],
  [2000, '#5b97d3'],
  [2500, '#4a63b8'],
  [3000, '#4b3594'],
  [3500, '#3a1266'],
]
export const LOW = '#8d939b'
export const rampColour = (metres: number): string =>
  (RAMP.findLast(([m]) => metres >= m) ?? RAMP[0]!)[1]
