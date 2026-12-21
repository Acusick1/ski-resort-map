export const SOURCE = 'areas'
// Non-matching areas: faint grey context, not interactive.
export const CONTEXT = 'area-context'
// Matching areas outside the label tier.
export const DOTS = 'area-dots'
// The label tier: full-size pins sized by piste km.
export const PINS = 'area-pins'
// The hovered and selected areas.
export const ACTIVE = 'area-active'
export const PIN_LABELS = 'area-pin-labels'
export const INTERACTIVE = [ACTIVE, PINS, DOTS]
