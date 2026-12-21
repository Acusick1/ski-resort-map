export const LEVELS = ['beginner', 'intermediate', 'expert'] as const
export type Level = (typeof LEVELS)[number]
export type PisteKmByDifficulty = { green: number; blue: number; red: number; black: number }
// Band floor in metres, as a string key, to downhill piste km; zero bands are omitted.
export type PisteKmByBand = Record<string, number>

export type AreaProperties = {
  id: string
  name: string | null
  countries: string[]
  summit_elevation_m: number | null
  base_elevation_m: number | null
  vertical_m: number | null
  piste_km: number
  piste_km_by_difficulty: PisteKmByDifficulty
  piste_km_by_band: PisteKmByBand
  freeride_km: number
  good_for: Level[]
  snow: { value: number; kind: 'estimate' } | null
  glacier: boolean
  villages: string[]
  lift_count: number
  openskimap_url: string
}

export type AreaFeature = GeoJSON.Feature<GeoJSON.Point, AreaProperties>
export type AreaCollection = GeoJSON.FeatureCollection<GeoJSON.Point, AreaProperties>

export const UNNAMED = 'Unnamed ski area'
