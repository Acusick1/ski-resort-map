export const SOURCE = 'areas'
// The names, and the larger pins to keep the basemap's names off. A source draws nothing until its labels' fonts have loaded, so
// sharing one would hold the pins back.
export const LABEL_SOURCE = 'area-labels'
// Linked-area outlines, loaded on the first hover or select; only the hovered and selected show.
export const OUTLINE_SOURCE = 'outlines'
export const OUTLINE_FILL = 'outline-fill'
export const OUTLINE_LINE = 'outline-line'
// Non-matching areas: faint grey context, with a tooltip but no highlight or click.
export const CONTEXT = 'area-context'
// Matching areas, less the ones a larger pin would overlap, plus the open area.
export const PINS = 'area-pins'
// The hovered and selected areas.
export const ACTIVE = 'area-active'
// Invisible, over the larger pins, so the basemap's names keep off them.
export const PIN_GUARDS = 'area-pin-guards'
export const PIN_LABELS = 'area-pin-labels'
