export const LEVELS = ['beginner', 'intermediate', 'expert'] as const
export type Level = (typeof LEVELS)[number]
export type PisteKmByDifficulty = { green: number; blue: number; red: number; black: number }

export type AreaProperties = {
  id: string
  name: string | null
  countries: string[]
  summit_elevation_m: number | null
  base_elevation_m: number | null
  vertical_m: number | null
  piste_km: number
  piste_km_by_difficulty: PisteKmByDifficulty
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
