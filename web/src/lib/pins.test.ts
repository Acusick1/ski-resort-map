import { describe, expect, it } from 'vitest'
import { layoutPins, NAME_LIMIT, pickPin, pinRadius, type PinArea } from './pins'
import type { ScreenRect } from './results'

const WORLD = 512
// The inverse of the map's projection at zoom 5, so tests can place areas in screen pixels.
const ZOOM = 5
const at = (x: number, y: number, zoom = ZOOM): [number, number] => {
  const size = WORLD * 2 ** zoom
  const n = Math.PI - (2 * Math.PI * (y + size / 2)) / size
  return [(x / size) * 360, (180 / Math.PI) * Math.atan(Math.sinh(n))]
}
const project = (offset = 0, zoom = ZOOM) => ([lng, lat]: [number, number]) => {
  const size = WORLD * 2 ** zoom
  const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * size
  return { x: (lng / 360) * size + offset, y: y - size / 2 }
}

const area = (id: string, piste_km: number, lngLat: [number, number], name = id): PinArea => ({
  id,
  name,
  piste_km,
  lngLat,
})
// Ten pixels a character, on lines 15 px apart.
const measure = (text: string) => text.length * 10

const layout = (areas: PinArea[], over: Partial<Parameters<typeof layoutPins>[1]> = {}) =>
  layoutPins(areas, {
    zoom: ZOOM,
    open: null,
    project: project(),
    visible: { left: 0, top: 0, right: 1000, bottom: 700 },
    measure,
    ...over,
  })
const shown = (areas: PinArea[], over = {}) => [...layout(areas, over).shown].sort()

const overlap = (a: ScreenRect, b: ScreenRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

describe('pinRadius', () => {
  it('keeps pin areas in proportion to piste km at every zoom', () => {
    for (const zoom of [2, 4, 4.5, 7, 9, 11, 15]) {
      expect(pinRadius(400, zoom) / pinRadius(100, zoom)).toBeCloseTo(2)
      expect(pinRadius(10, zoom) / pinRadius(500, zoom)).toBeCloseTo(Math.sqrt(10 / 500))
    }
  })

  it('grows with the zoom, and holds beyond the ends of the scale', () => {
    expect(pinRadius(100, 4)).toBeCloseTo(4.5)
    expect(pinRadius(100, 5)).toBeCloseTo(5.5)
    expect(pinRadius(100, 8)).toBeCloseTo(9.5)
    expect(pinRadius(100, 11)).toBeCloseTo(12)
    expect(pinRadius(100, 3)).toBeCloseTo(4.5)
    expect(pinRadius(100, 16)).toBeCloseTo(12)
  })
})

describe('which pins show', () => {
  // At zoom 5 the radii are 0.55 × √km: 11 px for 400 km, 5.5 px for 100 km.
  const big = area('big', 400, at(500, 300))

  it('hides the smaller of two that overlap, whatever their order', () => {
    const small = area('small', 100, at(515, 300))
    expect(shown([big, small])).toEqual(['big'])
    expect(shown([small, big])).toEqual(['big'])
  })

  it('shows both once zooming in separates them', () => {
    const small = area('small', 100, at(515, 300))
    expect(shown([big, small], { zoom: 6, project: project(0, 6) })).toEqual(['big', 'small'])
  })

  it('shows one that only overlaps a hidden one', () => {
    const hidden = area('hidden', 100, at(515, 300))
    const beyond = area('beyond', 64, at(523, 300))
    expect(shown([big, hidden, beyond])).toEqual(['beyond', 'big'])
  })

  it('brings the smaller back when the larger stops matching', () => {
    expect(shown([area('small', 100, at(515, 300))])).toEqual(['small'])
  })

  it('does not change with panning, even when the larger is out of view', () => {
    const small = area('small', 100, at(515, 300))
    expect(shown([big, small], { project: project(-510) })).toEqual(['big'])
  })

  it('breaks a tie by id, so the order of the data does not matter', () => {
    const a = area('a', 100, at(500, 300))
    const b = area('b', 100, at(505, 300))
    expect(shown([a, b])).toEqual(['a'])
    expect(shown([b, a])).toEqual(['a'])
  })

  it('always shows the open area, without changing the others', () => {
    const open = area('open', 100, at(515, 300))
    const beyond = area('beyond', 64, at(523, 300))
    expect(shown([big, open, beyond], { open })).toEqual(['beyond', 'big', 'open'])
  })

  it('shows an open area that is not among the matching ones', () => {
    expect(shown([big], { open: area('other', 50, at(100, 100)) })).toEqual(['big', 'other'])
  })
})

describe('names', () => {
  const texts = (areas: PinArea[], over = {}) => layout(areas, over).names.map((n) => n.id)

  it('go below the pin when there is room', () => {
    const [name] = layout([area('one', 400, at(500, 300))]).names
    expect(name).toMatchObject({ id: 'one', text: 'one', side: 'below' })
    expect(name!.box.top).toBeGreaterThan(300 + pinRadius(400, ZOOM))
    expect((name!.box.left + name!.box.right) / 2).toBeCloseTo(500)
  })

  it('move above, right, then left of the pin to stay clear of larger pins', () => {
    const pin = area('pin', 900, at(500, 300))
    const below = area('b', 400, at(500, 330))
    const above = area('a', 400, at(500, 270))
    const right = area('r', 400, at(530, 300))
    const side = (...others: PinArea[]) => layout([pin, ...others]).names.find((n) => n.id === 'pin')?.side
    expect(side(below)).toBe('above')
    expect(side(below, above)).toBe('right')
    expect(side(below, above, right)).toBe('left')
  })

  it('are left out, with the pin kept, when nowhere is clear', () => {
    const pin = area('pin', 900, at(500, 300))
    const around = [
      area('b', 400, at(500, 330)),
      area('a', 400, at(500, 270)),
      area('r', 400, at(530, 300)),
      area('l', 400, at(470, 300)),
    ]
    const result = layout([pin, ...around])
    expect(result.names.map((n) => n.id)).not.toContain('pin')
    expect(result.shown).toContain('pin')
  })

  it('never overlap each other or a larger pin in a crowd', () => {
    const crowd = Array.from({ length: 200 }, (_, i) =>
      area(`area ${i}`, 10 + ((i * 97) % 480), at(300 + ((i * 53) % 400), 150 + ((i * 89) % 400)), `Resort number ${i}`),
    )
    const { names, shown } = layout(crowd)
    expect(names.length).toBeGreaterThan(5)
    names.forEach((n, i) => {
      for (const other of names.slice(i + 1)) expect(overlap(n.box, other.box)).toBe(false)
    })
    for (const a of crowd.filter((c) => shown.has(c.id))) {
      const r = pinRadius(a.piste_km, ZOOM)
      if (r <= 5) continue
      const { x, y } = project()(a.lngLat)
      const pin = { left: x - r, right: x + r, top: y - r, bottom: y + r }
      for (const n of names) expect(overlap(n.box, pin)).toBe(false)
    }
  })

  it('go to the largest areas in view, up to the limit', () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      area(`${i}`, 10 + i, at(50 + (i % 8) * 110, 50 + Math.floor(i / 8) * 110)),
    )
    const named = texts(many)
    expect(named).toHaveLength(NAME_LIMIT)
    expect(named).toContain('39')
    expect(named).not.toContain('0')
    expect(texts([area('off', 400, at(-50, 300)), area('on', 10, at(500, 300))])).toEqual(['on'])
  })

  it('stay inside the visible map', () => {
    const side = (x: number, y: number) => layout([area('a long name', 100, at(x, y))]).names[0]?.side
    expect(side(500, 690)).toBe('above')
    expect(side(20, 300)).toBe('right')
    expect(side(980, 300)).toBe('left')
    expect(layout([area('a long name', 100, at(20, 300))], { visible: { left: 0, top: 0, right: 100, bottom: 700 } }).names).toEqual([])
  })

  it('go to the open area even when nowhere is clear, where they cover the fewest pins', () => {
    const open = area('open', 900, at(500, 300))
    const around = [
      area('b', 400, at(500, 330)),
      area('a', 400, at(500, 270)),
      area('a2', 100, at(520, 270)),
      area('r', 400, at(530, 300)),
      area('r2', 100, at(548, 300)),
      area('l', 400, at(470, 300)),
      area('l2', 100, at(452, 300)),
    ]
    expect(layout([open, ...around], { open }).names[0]).toMatchObject({ id: 'open', side: 'below' })
  })

  it('go to the open area first', () => {
    const open = area('open', 20, at(500, 312))
    const big = area('big', 400, at(500, 280))
    expect(texts([big, open], { open })[0]).toBe('open')
  })

  it('list the open area first among the pins, and which pins are large', () => {
    const open = area('open', 20, at(100, 100))
    const { shown, large } = layout([area('big', 400, at(500, 280)), open], { open })
    expect([...shown]).toEqual(['open', 'big'])
    expect([...large]).toEqual(['big'])
  })

  it('wrap a long name onto short lines', () => {
    const [name] = layout([area('x', 100, at(500, 300), 'Skicircus Saalbach Hinterglemm')]).names
    expect(name!.text).toBe('Skicircus\nSaalbach\nHinterglemm')
  })
})

describe('pickPin', () => {
  const pins = [
    { id: 'big', x: 100, y: 100, radius: 12 },
    { id: 'small', x: 120, y: 100, radius: 2 },
  ]

  it('picks the pin pointed at, even with another one nearby', () => {
    expect(pickPin(pins, { x: 111, y: 100 }, 14)).toBe('big')
    expect(pickPin(pins, { x: 119, y: 100 }, 14)).toBe('small')
  })

  it('picks the nearest pin within reach, by its edge', () => {
    expect(pickPin(pins, { x: 126, y: 100 }, 6)).toBe('small')
    expect(pickPin(pins, { x: 114, y: 100 }, 6)).toBe('big')
  })

  it('picks nothing beyond reach', () => {
    expect(pickPin(pins, { x: 140, y: 100 }, 6)).toBeNull()
    expect(pickPin(pins, { x: 134, y: 100 }, 14)).toBe('small')
  })

  it('picks the first of two pins that overlap', () => {
    expect(pickPin([{ id: 'open', x: 105, y: 100, radius: 10 }, ...pins], { x: 104, y: 100 }, 6)).toBe('open')
  })
})
