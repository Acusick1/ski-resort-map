// PROTOTYPE, throwaway. Joins the outlines of nearby areas into regions, one set per half zoom level.
import { area, EndType, inflatePaths, JoinType, pointInPolygon, PointInPolygonResult, simplifyPaths, type Path64 } from 'clipper2-ts'
import type { OutlineCollection } from '../lib/outlines'
import { UNNAMED, type AreaProperties } from '../lib/types'

export const STEPS = [4, 4.5, 5, 5.5, 6, 6.5, 7]
// Where the regions have given way to the real outlines.
export const END = 7.5

const WORLD = 2 ** 30
const KM = WORLD / (40075 * Math.cos((47 * Math.PI) / 180))

export type RegionProps = { key: string; step: number; count: number; km: number; leader: string; leaderName: string; bbox: string }
export type Shape = { id: string; paths: Path64[]; at: { x: number; y: number } }
export type Regions = { shapes: GeoJSON.Feature<GeoJSON.Polygon, RegionProps>[]; points: GeoJSON.Feature<GeoJSON.Point, RegionProps>[] }

const toWorld = ([lng, lat]: GeoJSON.Position) => ({
  x: Math.round(((lng! + 180) / 360) * WORLD),
  y: Math.round((0.5 - Math.log(Math.tan(Math.PI / 4 + (lat! * Math.PI) / 360)) / (2 * Math.PI)) * WORLD),
})
const toLngLat = (p: { x: number; y: number }): [number, number] => [
  (p.x / WORLD) * 360 - 180,
  (Math.atan(Math.exp((0.5 - p.y / WORLD) * 2 * Math.PI)) * 360) / Math.PI - 90,
]

export const prepare = (outlines: OutlineCollection): Shape[] =>
  outlines.features.map(({ geometry, properties: { id } }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    const paths = polygons.map((p) => {
      const path = p[0]!.slice(0, -1).map(toWorld)
      return area(path) < 0 ? path.reverse() : path
    })
    return { id, paths, at: paths[0]![0]! }
  })

// At most `reachKm`, and never more than 8 px on screen, so regions split up on the way in.
const reachAt = (step: number, reachKm: number): number => Math.min(reachKm * KM, (8 * WORLD) / (512 * 2 ** step))

export const regionsAt = (step: number, shapes: Shape[], areas: Map<string, AreaProperties>, reachKm: number): Regions => {
  const px = WORLD / (512 * 2 ** step)
  const reach = reachAt(step, reachKm)
  // How far the region stays out from the borders: enough to see the smallest.
  const margin = Math.min(reach, Math.max(3 * px, reach * 0.4))
  // Detail that wouldn't show at this zoom costs most of the time. A ring too small to survive goes in as a dot.
  const paths = shapes.flatMap((s) =>
    s.paths.map((p) => {
      const simple = simplifyPaths([p], px / 3)[0]
      return simple && simple.length > 2 ? simple : p.filter((_, i) => i % Math.ceil(p.length / 4) === 0)
    }),
  )
  const grown = inflatePaths(paths, reach, JoinType.Round, EndType.Polygon, 2, px / 4)
  const joined = margin < reach ? inflatePaths(grown, margin - reach, JoinType.Round, EndType.Polygon, 2, px / 4) : grown
  const rings = simplifyPaths(joined, px / 4)
    .filter((p) => area(p) > 0)
    .map((path) => {
      let [w, n, e, s] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const { x, y } of path) [w, n, e, s] = [Math.min(w, x), Math.min(n, y), Math.max(e, x), Math.max(s, y)]
      return { path, w, n, e, s, members: [] as Shape[] }
    })
    .sort((a, b) => area(b.path) - area(a.path))
  for (const shape of shapes) {
    const { x, y } = shape.at
    rings
      .find((r) => x >= r.w && x <= r.e && y >= r.n && y <= r.s && pointInPolygon(shape.at, r.path) !== PointInPolygonResult.IsOutside)
      ?.members.push(shape)
  }
  const out: Regions = { shapes: [], points: [] }
  rings.forEach(({ path, w, n, e, s, members }, i) => {
    const known = members.map((m) => ({ m, a: areas.get(m.id) })).filter((k): k is { m: Shape; a: AreaProperties } => !!k.a)
    if (known.length === 0) return
    const leader = known.reduce((a, b) => (b.a.piste_km > a.a.piste_km ? b : a)).a
    const km = known.reduce((sum, k) => sum + k.a.piste_km, 0)
    const properties: RegionProps = {
      key: `${step}/${i}`, step, count: known.length, km, leader: leader.id, leaderName: leader.name ?? UNNAMED,
      bbox: JSON.stringify([toLngLat({ x: w, y: s }), toLngLat({ x: e, y: n })]),
    }
    const ring = path.map(toLngLat)
    out.shapes.push({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]!]] } })
    const weight = known.reduce((sum, k) => sum + k.a.piste_km + 1, 0)
    const mid = (axis: 'x' | 'y') => known.reduce((sum, k) => sum + k.m.at[axis] * (k.a.piste_km + 1), 0) / weight
    out.points.push({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: toLngLat({ x: mid('x'), y: mid('y') }) } })
  })
  return out
}
