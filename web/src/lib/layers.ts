export const SOURCE = 'areas'
// Linked-area outlines, loaded on the first hover or select; only the hovered and selected show.
export const OUTLINE_SOURCE = 'outlines'
export const OUTLINE_FILL = 'outline-fill'
export const OUTLINE_LINE = 'outline-line'
// Non-matching areas: faint grey context, with a tooltip but no highlight or click.
export const CONTEXT = 'area-context'
// Matching areas outside the label tier.
export const DOTS = 'area-dots'
// The label tier: full-size pins sized by piste km.
export const PINS = 'area-pins'
// The hovered and selected areas.
export const ACTIVE = 'area-active'
export const PIN_LABELS = 'area-pin-labels'
export const INTERACTIVE = [ACTIVE, PINS, DOTS]
