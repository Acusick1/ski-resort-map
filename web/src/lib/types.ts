export const LEVELS = ['beginner', 'intermediate', 'expert'] as const
export type Level = (typeof LEVELS)[number]
export type PisteKmByDifficulty = { green: number; blue: number; red: number; black: number }
// Band floor in metres, as a string key, to downhill piste km; zero bands are omitted.
export type PisteKmByBand = Record<string, number>
// The least shares of clear April satellite observations that showed snow, in percent.
export const APRIL_LEVELS = [80, 90, 95] as const
export type AprilLevel = (typeof APRIL_LEVELS)[number]
// Each level to the piste km whose cell showed snow at least that often. Piste without observations
// counts as without snow.
export type AprilSnowKm = Record<`${AprilLevel}`, number>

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
  // Null without observations; missing from datasets built before it was published.
  april_snow_km?: AprilSnowKm | null
  glacier: boolean
  villages: string[]
  lift_count: number
  openskimap_url: string
}

export type AreaFeature = GeoJSON.Feature<GeoJSON.Point, AreaProperties>
export type AreaCollection = GeoJSON.FeatureCollection<GeoJSON.Point, AreaProperties>

export const UNNAMED = 'Unnamed ski area'
