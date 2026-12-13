import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

/**
 * Coverage of a rounded rectangle spanning `0..size`, antialiased over `aa`
 * units: 1 inside, 0 outside.
 */
export function roundedRectCoverage(point: d.v2f, size: d.v2f, radius: number, aa: number): number {
  'use gpu'
  const half = size.mul(0.5)
  const corner = std.abs(point.sub(half)).sub(half).add(d.vec2f(radius))
  const distance =
    std.length(std.max(corner, d.vec2f(0))) + std.min(std.max(corner.x, corner.y), 0) - radius
  return std.clamp(0.5 - distance / aa, 0, 1)
}

export const LeafHit = d.struct({
  /** 1 where the leaf covers the pixel, 0 elsewhere, antialiased between. */
  coverage: d.f32,
  /** Distance from the hinge across the leaf, in points. */
  across: d.f32,
  /** Height of the leaf above the page at this pixel, in points. */
  lift: d.f32,
})

/**
 * Casts the ray through `point` (on the page plane, in points) from an eye
 * `perspective` points in front of the page centre, onto a leaf of the page
 * turned `angle` radians about the vertical hinge through the page centre.
 *
 * The leaf is the half page between the hinge and its free edge; below a
 * right angle it lies over the right half, above it over the left. Its own
 * rounded outer corners are tested where the ray meets it, so the outline
 * follows the perspective.
 */
export function castOntoLeaf(
  point: d.v2f,
  pageSize: d.v2f,
  radius: number,
  aa: number,
  angle: number,
  perspective: number,
) {
  'use gpu'
  const hingeX = pageSize.x * 0.5
  const cosine = std.cos(angle)
  const sine = std.sin(angle)
  const offset = point.x - hingeX

  // Eye at (hingeX, centreY, perspective), looking down at the page. The ray
  // eye + t·(point − eye) meets the leaf plane at t; t ≤ 1 keeps it in front
  // of the page.
  const denominator = cosine * perspective + sine * offset
  let t = d.f32(0)
  if (std.abs(denominator) > 0.0001) {
    t = (cosine * perspective) / denominator
  }
  if (t <= 0.0001 || t > 1.0001) {
    return LeafHit({ coverage: 0, across: 0, lift: 0 })
  }
  // t may overshoot 1 by rounding where the leaf lies almost flat; a negative
  // lift would turn the blur and dimming (square roots, logs) into NaN.
  const lift = std.max(perspective * (1 - t), 0)
  const across = offset * t * cosine + lift * sine
  const leafY = pageSize.y * 0.5 + t * (point.y - pageSize.y * 0.5)
  // The leaf's outline in page coordinates: its front lies on the right half,
  // its back (past upright) on the left.
  let leafX = hingeX + across
  if (cosine < 0) {
    leafX = hingeX - across
  }
  // Nearer the eye a point covers fewer leaf units per pixel.
  const outline = roundedRectCoverage(d.vec2f(leafX, leafY), pageSize, radius, aa * t)
  const onLeaf = std.select(d.f32(0), d.f32(1), across >= 0)

  return LeafHit({ coverage: outline * onLeaf, across, lift })
}
