import { afterEach, expect, test, vi } from 'vitest'
import { loadPistes } from './pistes'

const EMPTY = { type: 'FeatureCollection', features: [] }

afterEach(() => vi.unstubAllGlobals())

test('fetches each file once, however often it is asked for', async () => {
  const fetch = vi.fn(async (_url: string) => Response.json(EMPTY))
  vi.stubGlobal('fetch', fetch)
  await Promise.all([loadPistes('a'), loadPistes('a'), loadPistes('b/c')])
  expect(await loadPistes('a')).toEqual(EMPTY)
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/data/pistes/a.geojson', '/data/pistes/b%2Fc.geojson'])
})

test('gives null when a file is missing, broken or unreachable, then tries again', async () => {
  const answers = [
    () => new Response(null, { status: 404 }),
    () => new Response('<html>'),
    () => Response.json({}),
    () => {
      throw new TypeError('offline')
    },
  ]
  const fetch = vi.fn(async () => answers.shift()?.() ?? Response.json(EMPTY))
  vi.stubGlobal('fetch', fetch)
  for (let i = 0; i < 4; i++) expect(await loadPistes('flaky')).toBeNull()
  expect(await loadPistes('flaky')).toEqual(EMPTY)
})
