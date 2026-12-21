import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { randf } from '@typegpu/noise'
import { common, type TgpuRoot, tgpu } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

/** How the light appears when Intro opens. `still` is for Reduce Motion: no fade. */
export type Appearance = 'fade' | 'still'

export type BoltLightOptions = {
  appearance: Appearance
}

// The light is laid out on a 390 × 844 frame (the reference sketch), scaled to
// the surface width and anchored to its bottom edge: the bolt always leaves the
// screen through the bottom, whatever the height.
const FRAME_WIDTH = 390
const FRAME_HEIGHT = 844

// Bolt: M318 360 H214 L150 640 H238 L196 900 L372 560 H282 L334 360 Z, in frame
// units. Its horizontal edges add nothing to the blur integral below, so only
// the four slanted ones are listed, each as (start.xy, end.xy) in path order.
const BOLT_TOP = 360
const SLANTED_EDGES = tgpu.const(d.arrayOf(d.vec4f, 4), [
  d.vec4f(214, 360, 150, 640),
  d.vec4f(238, 640, 196, 900),
  d.vec4f(196, 900, 372, 560),
  d.vec4f(282, 560, 334, 360),
])

// 8-point Gauss–Legendre on [-1, 1].
const GL_NODES = tgpu.const(
  d.arrayOf(d.f32, 8),
  [-0.9602899, -0.7966665, -0.5255324, -0.1834346, 0.1834346, 0.5255324, 0.7966665, 0.9602899],
)
const GL_WEIGHTS = tgpu.const(
  d.arrayOf(d.f32, 8),
  [0.1012285, 0.222381, 0.3137067, 0.3626838, 0.3626838, 0.3137067, 0.222381, 0.1012285],
)

// Current Blue and its ramp (DESIGN.md), top to bottom of the bolt: it rises
// out of the black and is brightest near the bottom, where the actions are.
// Unpremultiplied, interpolated like a Skia gradient.
const BOLT_SPAN = 540
const RAMP_STOPS = tgpu.const(d.arrayOf(d.f32, 5), [0, 0.38, 0.72, 0.9, 1])
const RAMP_COLORS = tgpu.const(d.arrayOf(d.vec4f, 5), [
  d.vec4f(4 / 255, 133 / 255, 247 / 255, 0),
  d.vec4f(4 / 255, 118 / 255, 224 / 255, 0.55),
  d.vec4f(61 / 255, 155 / 255, 250 / 255, 0.92),
  d.vec4f(90 / 255, 169 / 255, 250 / 255, 1),
  d.vec4f(47 / 255, 140 / 255, 245 / 255, 0.85),
])
const BLOOM_RGB = d.vec3f(4 / 255, 118 / 255, 224 / 255)
const FLOOR_RGB = d.vec3f(4 / 255, 133 / 255, 247 / 255)

const CORE_SIGMA = 4.5
const BLOOM_SIGMA = 48
const BLOOM_ALPHA = 0.32
const FLOOR_ALPHA = 0.28
const FLOOR_CENTER = d.vec2f(234, 844)
const FLOOR_RADIUS = 273

// The fade matches Reanimated's FadeIn with Easing.out(Easing.exp).
const FADE_SECONDS = 2.3

const Params = d.struct({
  // Surface height / width.
  aspect: d.f32,
  // 0 → 1: how far the light has come up.
  level: d.f32,
  // Drawing-buffer pixels, so the dither is per pixel.
  resolution: d.vec2f,
})

/** Standard normal CDF (Abramowitz–Stegun 7.1.26, error < 1.5e-7). */
const phi = (z: number) => {
  'use gpu'
  const x = std.abs(z) * 0.70710678
  const t = 1 / (1 + 0.3275911 * x)
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
  return 0.5 + 0.5 * std.sign(z) * (1 - poly * std.exp(-x * x))
}

/**
 * One slanted edge's share of the bolt blurred by a Gaussian of `sigma`. By
 * Green's theorem the blurred polygon is the sum over its edges of
 * ∫ Φ((x(y) − px) / σ) · g(y − py) dy; the integral runs over the edge's span
 * within ±4σ of the pixel. Exact to 0.004 against a sampled Gaussian blur, and
 * continuous in the pixel position, so it neither bands nor steps.
 */
const edgeBlur = (edge: d.v4f, p: d.v2f, sigma: number) => {
  'use gpu'
  const y0 = std.clamp(edge.y, p.y - 4 * sigma, p.y + 4 * sigma)
  const y1 = std.clamp(edge.w, p.y - 4 * sigma, p.y + 4 * sigma)
  const mid = (y0 + y1) * 0.5
  const half = (y1 - y0) * 0.5
  let sum = d.f32(0)
  for (const i of std.range(8)) {
    const y = mid + half * GL_NODES.$[i]
    const x = edge.x + ((edge.z - edge.x) * (y - edge.y)) / (edge.w - edge.y)
    const u = (y - p.y) / sigma
    sum += GL_WEIGHTS.$[i] * phi((x - p.x) / sigma) * std.exp(-0.5 * u * u)
  }
  return (sum * half) / (sigma * 2.50662827)
}

/** The bolt's coverage at `p`, blurred by a Gaussian of `sigma`. */
const boltBlur = (p: d.v2f, sigma: number) => {
  'use gpu'
  let sum = d.f32(0)
  for (const i of std.range(4)) {
    sum += edgeBlur(SLANTED_EDGES.$[i], p, sigma)
  }
  // The path runs clockwise on screen (y down), so the integral is negative.
  return std.clamp(-sum, 0, 1)
}

const ramp = (y: number) => {
  'use gpu'
  const t = std.clamp((y - BOLT_TOP) / BOLT_SPAN, 0, 1)
  let color = d.vec4f(RAMP_COLORS.$[4])
  for (const i of std.range(4)) {
    const start = RAMP_STOPS.$[i]
    const end = RAMP_STOPS.$[i + 1]
    if (t >= start && t < end) {
      color = std.mix(RAMP_COLORS.$[i], RAMP_COLORS.$[i + 1], (t - start) / (end - start))
    }
  }
  return color
}

/** Premultiplied `top` over premultiplied `bottom`. */
const over = (top: d.v4f, bottom: d.v4f) => {
  'use gpu'
  return std.add(top, std.mul(bottom, 1 - top.w))
}

/** How far the light has come up after `seconds`, 0 → 1. */
function lightLevel(appearance: Appearance, seconds: number) {
  if (appearance === 'still' || seconds >= FADE_SECONDS) return 1
  return 1 - 2 ** ((-10 * seconds) / FADE_SECONDS)
}

/**
 * The soft bolt of light behind Intro: an exact Gaussian bloom and soft core
 * of the bolt, a floor glow, and a ±1-step dither before output, all in float,
 * so the soft light on black does not band. Draws only while it fades in, then
 * once per resize or resume.
 */
export function createScene(root: TgpuRoot, surface: Surface, options: BoltLightOptions) {
  const params = root.createUniform(Params)

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const p = d.vec2f(
        uv.x * FRAME_WIDTH,
        FRAME_HEIGHT - (1 - uv.y) * params.$.aspect * FRAME_WIDTH,
      )
      // Above the bolt by more than 4σ of the bloom there is no light.
      if (p.y < BOLT_TOP - 4 * BLOOM_SIGMA) {
        return d.vec4f(0, 0, 0, 0)
      }
      const level = params.$.level

      const floorFalloff = 1 - std.clamp(std.distance(p, FLOOR_CENTER) / FLOOR_RADIUS, 0, 1)
      const floorA = FLOOR_ALPHA * level * floorFalloff
      let color = d.vec4f(std.mul(FLOOR_RGB, floorA), floorA)

      const bloomCoverage = boltBlur(p, BLOOM_SIGMA)
      const bloomA = BLOOM_ALPHA * level * bloomCoverage
      color = over(d.vec4f(std.mul(BLOOM_RGB, bloomA), bloomA), color)

      // The core sits within the bloom: skip it where the bloom is near zero.
      if (bloomCoverage > 0.01) {
        const core = ramp(p.y)
        const coreA = core.w * level * boltBlur(p, CORE_SIGMA)
        color = over(d.vec4f(std.mul(core.xyz, coreA), coreA), color)
      }

      // Triangular dither of ±1 step per pixel, only where there is light.
      randf.seed2(std.mul(uv, params.$.resolution))
      const noise = (randf.sample() + randf.sample() - 1) / 255
      const lit = std.step(0.5 / 255, color.w)
      const rgb = std.clamp(
        std.add(color.xyz, d.vec3f(noise * lit)),
        d.vec3f(0, 0, 0),
        d.vec3f(color.w),
      )
      return d.vec4f(rgb, color.w)
    },
    targets: { format: surface.format },
  })

  let seconds = 0
  let settled = false
  let drawnWidth = 0
  let drawnHeight = 0

  return {
    frame(frame: Frame) {
      seconds += frame.dt
      const resized = surface.width !== drawnWidth || surface.height !== drawnHeight
      // dt is 0 on the first frame and on the first after a pause: redraw then.
      if (settled && !resized && frame.dt > 0) return

      const level = lightLevel(options.appearance, seconds)
      params.write({
        aspect: surface.height / surface.width,
        level,
        resolution: d.vec2f(surface.width, surface.height),
      })
      pipeline
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame) })
        .draw(3)

      drawnWidth = surface.width
      drawnHeight = surface.height
      settled = level === 1
    },
  }
}
