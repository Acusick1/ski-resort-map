import Fuse from 'fuse.js'
import { UNNAMED, type AreaFeature } from './types'

export type SearchResult = {
  areaId: string
  label: string
  areaName: string
  isVillage: boolean
}

const MAX_RESULTS = 8

export const createSearch = (features: AreaFeature[]): ((query: string) => SearchResult[]) => {
  const entries = features.flatMap(({ properties: { id, name, villages } }): SearchResult[] => [
    ...(name === null ? [] : [{ areaId: id, label: name, areaName: name, isVillage: false }]),
    ...villages.map((v) => ({ areaId: id, label: v, areaName: name ?? UNNAMED, isVillage: true })),
  ])
  const fuse = new Fuse(entries, { keys: ['label'], ignoreDiacritics: true, threshold: 0.3 })
  return (query: string) => {
    const trimmed = query.trim()
    return trimmed ? fuse.search(trimmed, { limit: MAX_RESULTS }).map((r) => r.item) : []
  }
}
