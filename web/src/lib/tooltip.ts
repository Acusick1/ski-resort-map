import type { ScreenRect } from './results'

// From the pin's edge, which clears its highlight.
const PIN_GAP = 9
const EDGE_GAP = 8

export type Point = { x: number; y: number }
// A pin on screen, or a grey dot.
export type Circle = Point & { radius: number }

// Where a pin's tooltip goes: centred above the pin, or below it when the top has no room, and
// inside the visible map. Null when the pin itself is out of sight.
export const placeTooltip = (
  pin: Circle,
  size: { width: number; height: number },
  visible: ScreenRect,
): { left: number; top: number } | null => {
  if (pin.x < visible.left || pin.x > visible.right || pin.y < visible.top || pin.y > visible.bottom) {
    return null
  }
  const gap = pin.radius + PIN_GAP
  const above = pin.y - gap - size.height
  const top = above >= visible.top + EDGE_GAP ? above : pin.y + gap
  const maxLeft = visible.right - EDGE_GAP - size.width
  return {
    left: Math.max(visible.left + EDGE_GAP, Math.min(pin.x - size.width / 2, maxLeft)),
    top: Math.min(top, visible.bottom - EDGE_GAP - size.height),
  }
}
