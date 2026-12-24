import type { ScreenRect } from './results'

// Clears the cursor.
const GAP = 12
const EDGE_GAP = 8

export type Point = { x: number; y: number }

// Where the tooltip for the area under the mouse goes: centred above the mouse, or below it when the
// top has no room, and inside the visible map. Null when the mouse is off that part of the map.
export const placeTooltip = (
  at: Point,
  size: { width: number; height: number },
  visible: ScreenRect,
): { left: number; top: number } | null => {
  if (at.x < visible.left || at.x > visible.right || at.y < visible.top || at.y > visible.bottom) {
    return null
  }
  const above = at.y - GAP - size.height
  const top = above >= visible.top + EDGE_GAP ? above : at.y + GAP
  const maxLeft = visible.right - EDGE_GAP - size.width
  return {
    left: Math.max(visible.left + EDGE_GAP, Math.min(at.x - size.width / 2, maxLeft)),
    top: Math.min(top, visible.bottom - EDGE_GAP - size.height),
  }
}
