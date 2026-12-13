/**
 * How far a perspective camera must sit from a sphere of `radius` for the
 * sphere to fit the view on both axes.
 *
 * A camera's `fov` is vertical, so a distance that frames a subject at one
 * aspect ratio crops its sides at a narrower one. This fits whichever field of
 * view is narrower. Pad `radius` for breathing room.
 *
 * A worklet, so scene factories can call it on the three.js runtime; set
 * `camera.aspect` before calling.
 */
export function fitDistance(camera: { fov: number; aspect: number }, radius: number): number {
  'worklet'
  const vertical = (camera.fov * Math.PI) / 180
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect)
  return radius / Math.sin(Math.min(vertical, horizontal) / 2)
}
