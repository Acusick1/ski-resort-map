// PROTOTYPE, throwaway. Whole-map colour schemes, chosen with `?palette=` and applied on load.
export type Palette = {
  label: string
  basemap: 'liberty' | 'dark' | 'fiord' | 'positron'
  // By altitude: 1500, 2000, 2500, 3000, 3500 and 4300 m.
  land: [string, string, string, string, string, string]
  landOpacity: number
  // Land under the chosen altitude, and how that looks in the slider.
  below: string
  belowKey: string
  shadow: string
  highlight: string
  sky: string
  fog: string
  // Low to high density.
  glow: [string, string, string]
  marker: string
  markerEdge: string
  name: string
  nameEdge: string
  // The areas' fill, from afar and with the pistes showing.
  area: [string, string]
  // Repaints the dark basemap.
  tint?: { land: string; water: string; wood: string; road: string; border: string; place: string }
}

export const PALETTES = {
  night: {
    label: 'Night', basemap: 'dark',
    land: ['#3a4c6b', '#5a6f92', '#8c9ebb', '#c3cedd', '#f2f5f9', '#ffffff'], landOpacity: 1,
    below: 'rgba(16, 22, 34, 0.55)', belowKey: '#141a26', shadow: '#02040a', highlight: '#5d6f8f',
    sky: '#0b1220', fog: '#1a2436', glow: ['#ff7a1a', '#ff9d2e', '#ffd36b'],
    marker: '#ffb02e', markerEdge: '#0c0f16', name: '#fff1d6', nameEdge: '#0c0f16', area: ['#ff9d2e', '#ffe2b0'],
  },
  dusk: {
    label: 'Dusk', basemap: 'dark',
    land: ['#465a7c', '#647a9e', '#94a6c2', '#c8d2e0', '#f4f6fa', '#ffffff'], landOpacity: 1,
    below: 'rgba(30, 40, 58, 0.45)', belowKey: '#1f293b', shadow: '#070b14', highlight: '#6b7e9f',
    sky: '#16203a', fog: '#27344b', glow: ['#ff7a1a', '#ff9d2e', '#ffd36b'],
    marker: '#ffb02e', markerEdge: '#0c0f16', name: '#fff1d6', nameEdge: '#0c0f16', area: ['#ff9d2e', '#ffe2b0'],
    tint: { land: '#1f293b', water: '#121927', wood: '#232e42', road: '#33415a', border: '#5a6b88', place: '#a3afc2' },
  },
  twilight: {
    label: 'Twilight', basemap: 'dark',
    land: ['#566b8f', '#7489ad', '#9fb0ca', '#cdd7e4', '#f5f7fa', '#ffffff'], landOpacity: 1,
    below: 'rgba(48, 62, 86, 0.4)', belowKey: '#303d54', shadow: '#0f1626', highlight: '#7d90b1',
    sky: '#24314c', fog: '#3b4a65', glow: ['#ff7a1a', '#ff9d2e', '#ffd36b'],
    marker: '#ffb02e', markerEdge: '#0c0f16', name: '#fff1d6', nameEdge: '#0c0f16', area: ['#ff9d2e', '#ffe2b0'],
    tint: { land: '#303d54', water: '#1d273a', wood: '#35435c', road: '#475773', border: '#7485a3', place: '#b7c2d3' },
  },
  slate: {
    label: 'Slate', basemap: 'fiord',
    land: ['#63749a', '#8092b4', '#a6b5cd', '#d0d9e6', '#f5f7fa', '#ffffff'], landOpacity: 1,
    below: 'rgba(48, 60, 88, 0.45)', belowKey: '#3d4a68', shadow: '#1a2136', highlight: '#8c9dbd',
    sky: '#2b3550', fog: '#4a5878', glow: ['#ff3d7f', '#ff5c8f', '#ffb3c8'],
    marker: '#ff5c8f', markerEdge: '#ffffff', name: '#ffffff', nameEdge: '#222b42', area: ['#ff5c8f', '#ffe3ec'],
  },
  day: {
    label: 'Day', basemap: 'positron',
    land: ['#2f4a63', '#4b6984', '#7590a8', '#a3b7c8', '#d0dbe4', '#ffffff'], landOpacity: 0.9,
    below: 'rgba(255, 255, 255, 0.2)', belowKey: '#dfe2e1', shadow: '#33475a', highlight: '#ffffff',
    sky: '#a9c4d8', fog: '#e6ecef', glow: ['#f0441f', '#ee5a24', '#ffb347'],
    marker: '#e23d12', markerEdge: '#ffffff', name: '#8f2105', nameEdge: '#ffffff', area: ['#f0441f', '#ffd9c7'],
  },
  now: {
    label: 'Today’s colours', basemap: 'liberty',
    land: ['#8fc3e3', '#5b97d3', '#4a63b8', '#4b3594', '#3a1266', '#f4effa'], landOpacity: 0.8,
    below: 'rgba(255, 255, 255, 0.45)', belowKey: '#d5d9dc', shadow: '#38424f', highlight: '#ffffff',
    sky: '#7fb2e0', fog: '#e6eff7', glow: ['#ffb000', '#ff9500', '#fff3c4'],
    marker: '#ffb000', markerEdge: '#14202e', name: '#ffffff', nameEdge: '#14202e', area: ['#ffb000', '#ffffff'],
  },
} satisfies Record<string, Palette>
export type PaletteKey = keyof typeof PALETTES
export const PALETTE_KEYS = Object.keys(PALETTES) as PaletteKey[]

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
// The first round's variants keep today's colours.
export const firstRound = ['A', 'B', 'C', 'now'].includes(params.get('variant') ?? '')
export const startDark = !firstRound && params.get('panel') !== 'light'
const asked = params.get('palette') as PaletteKey
export const paletteKey: PaletteKey = firstRound ? 'now' : PALETTE_KEYS.includes(asked) ? asked : 'twilight'

// The colour of the resorts: the palette's own, or white.
export const white = !firstRound && params.get('resorts') !== 'colour'
const own: Palette = PALETTES[paletteKey]
export const palette: Palette = white
  ? { ...own, glow: ['#dfe9ff', '#f3f7ff', '#ffffff'], marker: '#ffffff', markerEdge: '#0c0f16', name: '#ffffff', nameEdge: '#0c0f16', area: ['#ffffff', '#ffffff'] }
  : own
