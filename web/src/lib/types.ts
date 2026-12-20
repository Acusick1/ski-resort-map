export type AreaProperties = {
  id: string
  name: string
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

export const DATA_URL = `${import.meta.env.BASE_URL}data/linked-areas.geojson`
