// How much further out than MapLibre's own fit a tilted map must be. `cameraForBounds` fits a box as
// seen from straight above, but tilting enlarges the box's near side, which can then spill over the
// sides of the space it was fitted to.
export type Fit = {
  // The box as seen from above at the fitted zoom, on a map turned as this one is.
  box: { width: number; height: number }
  // The width it has to fit in.
  available: number
  pitch: number
  // From the camera to the middle of the map. All in pixels.
  distance: number
}

export const zoomOutForTilt = ({ box, available, pitch, distance }: Fit): number => {
  const nearer = (box.height / 2) * Math.sin((pitch * Math.PI) / 180)
  // Taken before zooming out, so a little more than needed.
  const nearWidth = box.width / Math.max(0.1, 1 - nearer / distance)
  return Math.max(0, Math.log2(nearWidth / available))
}
