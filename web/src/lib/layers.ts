// Areas, as points for their names.
export const SOURCE = 'areas'
// Each with its marker, until the markers have faded.
export const MARKED_NAMES = 'area-marked-names'
export const NAMES = 'area-names'
// The hovered and open areas' names, which show even where they cover others.
export const ACTIVE_NAMES = 'area-active-names'

// The same points for markers alone. A source shows nothing until the fonts of all its layers have
// arrived, and markers don't wait for fonts.
export const MARKER_SOURCE = 'marker-points'
// Stand in for the markers in MARKED_NAMES until those show.
export const MARKERS = 'area-markers'
// The hovered and open areas' markers.
export const ACTIVE_MARKERS = 'area-active-markers'

export const OUTLINE_SOURCE = 'outlines'
export const FILLS = 'area-fills'
// More fill for the hovered and open areas.
export const ACTIVE_FILLS = 'area-active-fills'
export const OUTLINES = 'area-outlines'

export const PISTE_SOURCE = 'pistes'
export const LIFTS = 'lifts'
export const PISTE_EDGES = 'piste-edges'
export const PISTES = 'pistes'

export const ELEVATION = 'elevation'
// MapLibre advises a source of its own for the terrain.
export const TERRAIN = 'terrain'
export const LAND = 'land-colour'
export const HILLSHADE = 'hillshade'
