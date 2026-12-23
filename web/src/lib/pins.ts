// The rules for the pins of matching areas: how big each is, which show, and where names go.
import type { ScreenRect } from './results'
import type { Point } from './tooltip'

export type PinArea = { id: string; name: string; piste_km: number; lngLat: [number, number] }
export type Box = { left: number; top: number; right: number; bottom: number }

// A pin's radius is √(piste km) times a factor that depends only on the zoom, so its area is in
// proportion to piste km. Factors are for the zooms given, with straight lines between them.
export const PIN_SCALE: readonly (readonly [zoom: number, factor: number])[] = [
  [4, 0.45],
  [6, 0.65],
  [8, 0.95],
  [11, 1.2],
]

const pinFactor = (zoom: number): number => {
  const next = PIN_SCALE.findIndex(([z]) => zoom <= z)
  if (next === 0) return PIN_SCALE[0]![1]
  if (next === -1) return PIN_SCALE.at(-1)![1]
  const [z0, f0] = PIN_SCALE[next - 1]!
  const [z1, f1] = PIN_SCALE[next]!
  return f0 + ((zoom - z0) / (z1 - z0)) * (f1 - f0)
}

export const pinRadius = (pisteKm: number, zoom: number): number => Math.sqrt(pisteKm) * pinFactor(zoom)

// Names, and the basemap's, may cover pins up to this radius.
export const SMALL_PIN = 5
export const NAME_LIMIT = 25
export const NAME_SIZE = 12.5
export const NAME_LINE_HEIGHT = 1.2
const NAME_WIDTH = 125
// Between a pin and its name.
const NAME_GAP = 4

const bySize = (a: PinArea, b: PinArea): number => b.piste_km - a.piste_km || a.id.localeCompare(b.id)

// Where a point is on the whole world's map at this zoom, in pixels. Unlike a screen position, it
// doesn't depend on where the map is or how it is turned.
const worldPoint = ([lng, lat]: [number, number], zoom: number): Point => {
  const size = 512 * 2 ** zoom
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * size,
  }
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

// Largest first, an area shows unless its pin would overlap that of one already showing.
const withoutOverlaps = (sorted: PinArea[], zoom: number): PinArea[] => {
  const placed: { at: Point; radius: number }[] = []
  return sorted.filter((area) => {
    const at = worldPoint(area.lngLat, zoom)
    const radius = pinRadius(area.piste_km, zoom)
    if (placed.some((p) => distance(p.at, at) < p.radius + radius)) return false
    placed.push({ at, radius })
    return true
  })
}

type Side = 'below' | 'above' | 'right' | 'left'
export type PinName = {
  id: string
  // With its line breaks.
  text: string
  side: Side
  // From the pin's centre to the near edge of the name.
  gap: number
  box: Box
}

const wrap = (name: string, measure: (text: string) => number): string[] => {
  const lines: string[] = []
  for (const word of name.split(/\s+/)) {
    const joined = lines.length > 0 ? `${lines.at(-1)} ${word}` : word
    if (lines.length > 0 && measure(joined) <= NAME_WIDTH) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return lines
}

const around = ({ x, y }: Point, r: number): Box => ({ left: x - r, top: y - r, right: x + r, bottom: y + r })

const overlap = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

// In the order they are tried.
const nameBoxes = ({ x, y }: Point, gap: number, width: number, height: number): [Side, Box][] => {
  const across = { left: x - width / 2, right: x + width / 2 }
  const beside = { top: y - height / 2, bottom: y + height / 2 }
  return [
    ['below', { ...across, top: y + gap, bottom: y + gap + height }],
    ['above', { ...across, top: y - gap - height, bottom: y - gap }],
    ['right', { ...beside, left: x + gap, right: x + gap + width }],
    ['left', { ...beside, left: x - gap - width, right: x - gap }],
  ]
}

type LayoutOptions = {
  zoom: number
  // Always shows and is named first, matching or not.
  open: PinArea | null
  project: (lngLat: [number, number]) => Point
  visible: ScreenRect
  // The width of a name's text, in pixels.
  measure: (text: string) => number
}

// Which of the matching areas' pins show depends only on the areas and the zoom; names also depend
// on what is in view.
export const layoutPins = (
  matching: PinArea[],
  { zoom, open, project, visible, measure }: LayoutOptions,
): { shown: Set<string>; names: PinName[] } => {
  const showing = withoutOverlaps(matching.toSorted(bySize), zoom)
  const isOpen = (a: PinArea): boolean => a.id === open?.id
  const pins = [...(open ? [open] : []), ...showing.filter((a) => !isOpen(a))].map((area) => ({
    area,
    at: project(area.lngLat),
    radius: pinRadius(area.piste_km, zoom),
  }))

  const obstacles = pins
    .filter((p) => p.radius > SMALL_PIN)
    .map((p) => ({ id: p.area.id, box: around(p.at, p.radius) }))
  const names: PinName[] = []
  for (const { area, at, radius } of pins) {
    if (names.length >= NAME_LIMIT) break
    if (at.x < visible.left || at.x > visible.right || at.y < visible.top || at.y > visible.bottom) continue
    const lines = wrap(area.name, measure)
    const width = Math.max(...lines.map(measure))
    const height = lines.length * NAME_SIZE * NAME_LINE_HEIGHT
    const gap = radius + NAME_GAP
    const place = nameBoxes(at, gap, width, height).find(
      ([, box]) =>
        !names.some((n) => overlap(n.box, box)) &&
        !obstacles.some((o) => o.id !== area.id && overlap(o.box, box)),
    )
    if (place) names.push({ id: area.id, text: lines.join('\n'), side: place[0], gap, box: place[1] })
  }
  return { shown: new Set(pins.map((p) => p.area.id)), names }
}

// The pin at the point, or else the one whose edge is nearest within reach. Give the pins in front
// first.
export const pickPin = (
  pins: { id: string; at: Point; radius: number }[],
  point: Point,
  reach: number,
): string | null => {
  let nearest: { id: string; away: number } | null = null
  for (const { id, at, radius } of pins) {
    const away = Math.max(0, distance(at, point) - radius)
    if (away <= reach && (nearest === null || away < nearest.away)) nearest = { id, away }
  }
  return nearest?.id ?? null
}
