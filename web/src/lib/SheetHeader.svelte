<script lang="ts">
  // The only part of the phone sheet that drags. The grabber button fills it, under the count.
  import type { Snippet } from 'svelte'
  import { nearestSnap, nextSnap, type Snap, type SnapHeights } from './sheet'

  let {
    snap,
    heights,
    dragHeight = $bindable(),
    onsnap,
    children,
  }: {
    snap: Snap
    heights: SnapHeights
    // The sheet's height while a drag is under way, else null.
    dragHeight: number | null
    onsnap: (snap: Snap) => void
    children?: Snippet
  } = $props()

  // Movement below this is a tap.
  const DRAG_THRESHOLD_PX = 4

  let grabber: HTMLButtonElement
  let pointer: { id: number; startY: number } | null = null
  let dragged = false

  export function focusGrabber(): void {
    grabber.focus()
  }

  const onDown = (e: PointerEvent): void => {
    if (pointer || e.button !== 0) return
    pointer = { id: e.pointerId, startY: e.clientY }
    dragged = false
    grabber.setPointerCapture(e.pointerId)
  }

  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== pointer?.id) return
    const up = pointer.startY - e.clientY
    if (!dragged) {
      if (Math.abs(up) < DRAG_THRESHOLD_PX) return
      dragged = true
    }
    dragHeight = Math.min(heights.full, Math.max(heights.peek, heights[snap] + up))
  }

  const onEnd = (e: PointerEvent): void => {
    if (e.pointerId !== pointer?.id) return
    pointer = null
    if (dragHeight === null) return
    const target = nearestSnap(dragHeight, heights)
    dragHeight = null
    onsnap(target)
  }

  // A drag that ends on the grabber also clicks it; a key press clicks with no detail.
  const onClick = (e: MouseEvent): void => {
    if (dragged && e.detail !== 0) return
    onsnap(nextSnap(snap))
  }
</script>

<!-- Without preventDefault, dragging down with a mouse can start a native drag of a link in the
  map credits, which move to where the press began, and that cancels the pointer. -->
<div class="header">
  <button
    type="button"
    aria-label="Panel height: {snap}"
    bind:this={grabber}
    onmousedown={(e) => e.preventDefault()}
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onEnd}
    onpointercancel={onEnd}
    onclick={onClick}
  >
    <span class="grip"></span>
  </button>
  <div class="count">{@render children?.()}</div>
</div>

<style>
  .header {
    position: relative;
    flex: none;
    height: 44px;
  }

  button {
    display: flex;
    justify-content: center;
    width: 100%;
    height: 100%;
    padding: 8px 0 0;
    border: 0;
    border-radius: 14px 14px 0 0;
    background: none;
    cursor: grab;
    touch-action: none;
  }

  button:focus-visible {
    outline-offset: -3px;
  }

  .grip {
    width: 40px;
    height: 5px;
    border-radius: 3px;
    background: var(--edge);
  }

  /* Presses go through to the grabber. */
  .count {
    position: absolute;
    right: 16px;
    bottom: 4px;
    left: 16px;
    text-align: center;
    pointer-events: none;
  }
</style>
