import { expect, test } from 'vitest'
import { withCamera, withPitch } from './mapHash'

test.each([
  ['#map=9/47.1/10.25', '#map=9/47.1/10.25/0/62'],
  ['#map=9/47.1/10.25/30', '#map=9/47.1/10.25/30/62'],
  ['#map=9/47.1/10.25/30/45', '#map=9/47.1/10.25/30/45'],
  ['#map=9/47.1/10.25/0/85', '#map=9/47.1/10.25/0/70'],
  ['#map=9/47.1/10.25/0/0', '#map=9/47.1/10.25/0/1'],
  ['#map=x', '#map=x'],
  ['', ''],
])('%j becomes %j', (hash, expected) => {
  expect(withPitch(hash)).toBe(expected)
})

test('a camera replaces the map in the hash and leaves the rest', () => {
  const camera = { center: { lng: 6.5, lat: 45.25 }, zoom: 9.5, bearing: -30, pitch: 61.6 }
  expect(withCamera('#map=1/2/3&other=x', camera)).toBe('#map=9.50/45.25000/6.50000/-30.0/62&other=x')
})
