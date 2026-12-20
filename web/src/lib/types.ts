export type AreaProperties = {
  id: string
  name: string | null
  countries: string[]
  summit_elevation_m: number | null
  base_elevation_m: number | null
  vertical_m: number | null
  piste_km: number
  lift_count: number
  openskimap_url: string
}

export type AreaFeature = GeoJSON.Feature<GeoJSON.Point, AreaProperties>
export type AreaCollection = GeoJSON.FeatureCollection<GeoJSON.Point, AreaProperties>

export const UNNAMED = 'Unnamed ski area'
