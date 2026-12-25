// Areas, as points for their names, each with its marker until those have faded.
export const SOURCE = 'areas'
export const NAMES = 'area-names'
// The hovered and open areas' names, which show even where they cover others.
export const ACTIVE_NAMES = 'area-active-names'

// The same points for markers alone. A source shows nothing until the fonts of all its layers have
// arrived, and markers don't wait for fonts.
export const MARKER_SOURCE = 'marker-points'
// Stand in for the markers in NAMES until those show.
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

// PROTOTYPE. The land by April snow, in place of altitude.
export const APRIL = 'april-snow'
export const APRIL_LAND = 'april-land-colour'
