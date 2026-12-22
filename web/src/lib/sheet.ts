// The phone bottom sheet's snap points.
export type Snap = 'peek' | 'half' | 'full'

export type SnapHeights = Record<Snap, number>

const SNAPS: Snap[] = ['peek', 'half', 'full']

// Fits the sheet's header, one row of applied chips, the search box and the quick filters.
const PEEK_PX = 176

// Snap heights in pixels; on a very short screen they never fall below the one before.
export const snapHeights = (viewport: number): SnapHeights => {
  const half = Math.max(PEEK_PX, Math.round(viewport * 0.5))
  return { peek: PEEK_PX, half, full: Math.max(half, Math.round(viewport * 0.92)) }
}

export const nearestSnap = (height: number, heights: SnapHeights): Snap =>
  SNAPS.reduce((best, s) =>
    Math.abs(heights[s] - height) < Math.abs(heights[best] - height) ? s : best,
  )

// Tapping the grabber goes up a step, and from full back to peek.
export const nextSnap = (snap: Snap): Snap => SNAPS[(SNAPS.indexOf(snap) + 1) % SNAPS.length]!
