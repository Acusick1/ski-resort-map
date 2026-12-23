import type { ScreenRect } from './results'

// Clears the largest pin with its highlight.
const PIN_GAP = 26
const EDGE_GAP = 8

export type Point = { x: number; y: number }

// Where a pin's tooltip goes: centred above the pin, or below it when the top has no room, and
// inside the visible map. Null when the pin itself is out of sight.
export const placeTooltip = (
  pin: Point,
  size: { width: number; height: number },
  visible: ScreenRect,
): { left: number; top: number } | null => {
  if (pin.x < visible.left || pin.x > visible.right || pin.y < visible.top || pin.y > visible.bottom) {
    return null
  }
  const above = pin.y - PIN_GAP - size.height
  const top = above >= visible.top + EDGE_GAP ? above : pin.y + PIN_GAP
  const maxLeft = visible.right - EDGE_GAP - size.width
  return {
    left: Math.max(visible.left + EDGE_GAP, Math.min(pin.x - size.width / 2, maxLeft)),
    top: Math.min(top, visible.bottom - EDGE_GAP - size.height),
  }
}
