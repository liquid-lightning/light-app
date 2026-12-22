import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { randf } from '@typegpu/noise'
import { common, type TgpuRoot, tgpu } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

type Rgb = [number, number, number]

/** How the bolt is pressed: into black card (dark theme) or into paper (light theme). */
export type BoltPalette = {
  dark: boolean
  /** The `--accent` token (Current Blue) as sRGB, 0–1: where the foil starts. */
  accent: Rgb
  /** The `--spark` token as sRGB, 0–1: the foil at the bolt's tip. */
  spark: Rgb
}

export type BoltPressOptions = {
  palette: BoltPalette
}

export type BoltPressScene = {
  /** Switches between card and paper, such as when the app theme changes; redraws once. */
  setPalette(next: BoltPalette): void
  frame(frame: Frame): void
}

// The bolt is laid out on a 390 × 844 frame (the reference sketch), scaled to
// the surface width and anchored to its bottom edge: the bolt always leaves the
// screen through the bottom, whatever the height.
const FRAME_WIDTH = 390
const FRAME_HEIGHT = 844
// The bolt sits this far right of its place in the sketch, so its foil tip runs clear
// of the "Import wallet" label; its right arm leaves through the screen's right edge.
const BOLT_OFFSET_X = 45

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
// Outside this box (the bolt plus its widest blur) nothing is drawn.
const BOUNDS = d.vec4f(120, 330, 402, 900)

// 8-point Gauss–Legendre on [-1, 1].
const GL_NODES = tgpu.const(
  d.arrayOf(d.f32, 8),
  [-0.9602899, -0.7966665, -0.5255324, -0.1834346, 0.1834346, 0.5255324, 0.7966665, 0.9602899],
)
const GL_WEIGHTS = tgpu.const(
  d.arrayOf(d.f32, 8),
  [0.1012285, 0.222381, 0.3137067, 0.3626838, 0.3626838, 0.3137067, 0.222381, 0.1012285],
)

// How deep the press is, top to bottom: it rises out of the page at the top
// and is deepest near the bottom, where the actions are.
const BOLT_SPAN = 540
const PRESS_STOPS = tgpu.const(d.arrayOf(d.f32, 5), [0, 0.38, 0.72, 0.9, 1])
const PRESS_DEPTHS = tgpu.const(d.arrayOf(d.f32, 5), [0, 0.63, 1, 1, 0.98])

// The pressed shape, lit from the top-left.
const SLOPE_STEP = 0.5
const SLOPE_GAIN = 7
const LIGHT_DIR = d.vec2f(-0.55, -0.83)
const OCCLUSION_SIGMA = 9

// Paper: the shadow side darkens, the lit side goes to white. Black card:
// shadows vanish into black, so lit edges and a faint sheen on the pressed
// floor carry the shape, and its edge is a little sharper than on paper,
// where the softness reads as depth rather than blur.
const PAPER_SIGMA = 2.2
const PAPER_SHADOW = 0.16
const PAPER_LIGHT = 1
const PAPER_OCCLUSION = 0.03
const CARD_SIGMA = 1.6
const CARD_SHADOW = 0.5
const CARD_LIGHT = 0.22
const CARD_FLOOR = 0.035

// One foil stamped into the lower stem, rising out of the press, with a slow
// sheen across it. Its color runs from Current Blue to Spark down the stem, so
// the tip is Spark where the bolt leaves the screen.
const FOIL_SIGMA = 1.4
const FOIL_SHADE = 0.25
const FOIL_RISE = d.vec2f(690, 745)
const FOIL_BLEND = d.vec2f(750, 815)

const Params = d.struct({
  // Surface height / width.
  aspect: d.f32,
  // Drawing-buffer pixels, so the dither is per pixel.
  resolution: d.vec2f,
  accent: d.vec3f,
  spark: d.vec3f,
  // 1: black card (dark theme); 0: paper (light theme).
  dark: d.f32,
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

/** How deep the press is at height `y`, 0 → 1. */
const pressAt = (y: number) => {
  'use gpu'
  const t = std.clamp((y - BOLT_TOP) / BOLT_SPAN, 0, 1)
  let depth = d.f32(PRESS_DEPTHS.$[4])
  for (const i of std.range(4)) {
    const start = PRESS_STOPS.$[i]
    const end = PRESS_STOPS.$[i + 1]
    if (t >= start && t < end) {
      depth = std.mix(PRESS_DEPTHS.$[i], PRESS_DEPTHS.$[i + 1], (t - start) / (end - start))
    }
  }
  return depth
}

/** The depth of the pressed bolt at `p`, with an edge softness of `sigma`. */
const depthAt = (p: d.v2f, sigma: number) => {
  'use gpu'
  return pressAt(p.y) * boltBlur(p, sigma)
}

/** Premultiplied `top` over premultiplied `bottom`. */
const over = (top: d.v4f, bottom: d.v4f) => {
  'use gpu'
  return std.add(top, std.mul(bottom, 1 - top.w))
}

/**
 * The bolt pressed into the page and its foil, as black and white layers over
 * whatever background is behind the canvas.
 */
const deboss = (p: d.v2f, accent: d.v3f, spark: d.v3f, dark: number) => {
  'use gpu'
  const sigma = std.mix(PAPER_SIGMA, CARD_SIGMA, dark)
  const depth = depthAt(p, sigma)
  const dx = d.vec2f(SLOPE_STEP, 0)
  const dy = d.vec2f(0, SLOPE_STEP)
  const slope = d.vec2f(
    depthAt(std.add(p, dx), sigma) - depthAt(std.sub(p, dx), sigma),
    depthAt(std.add(p, dy), sigma) - depthAt(std.sub(p, dy), sigma),
  )
  // A wall facing the light is lit, one facing away is in shadow.
  const shade = std.clamp((std.dot(slope, LIGHT_DIR) / (2 * SLOPE_STEP)) * SLOPE_GAIN, -1, 1)

  const occlusion = PAPER_OCCLUSION * (1 - dark) * pressAt(p.y) * boltBlur(p, OCCLUSION_SIGMA)
  const shadowK = std.mix(PAPER_SHADOW, CARD_SHADOW, dark)
  const lightK = std.mix(PAPER_LIGHT, CARD_LIGHT, dark)
  const shadowA = 1 - (1 - shadowK * std.max(-shade, 0)) * (1 - occlusion)
  const lightA = 1 - (1 - lightK * std.max(shade, 0)) * (1 - CARD_FLOOR * dark * depth)
  let color = over(d.vec4f(lightA, lightA, lightA, lightA), d.vec4f(0, 0, 0, shadowA))

  const foil = boltBlur(p, FOIL_SIGMA) * std.smoothstep(FOIL_RISE.x, FOIL_RISE.y, p.y)
  if (foil > 0) {
    const tint = std.mix(accent, spark, std.smoothstep(FOIL_BLEND.x, FOIL_BLEND.y, p.y))
    const sheen = std.smoothstep(-1, 1, std.sin((p.x * 0.8 + p.y * 0.6) / 14))
    const metal = std.mix(std.mul(tint, 0.78), std.min(std.mul(tint, 1.12), d.vec3f(1)), sheen)
    const lit = std.clamp(std.mul(metal, 1 + FOIL_SHADE * shade), d.vec3f(0), d.vec3f(1))
    color = over(d.vec4f(std.mul(lit, foil), foil), color)
  }
  return color
}

/**
 * The bolt behind Intro, blind-debossed into the page: paper in the light
 * theme, black card in the dark theme, lit from the top-left, with a foil in
 * its lower stem running from Current Blue to Spark where it leaves the
 * screen. Exact Gaussian edges and a ±1-step dither, all in float, so the soft
 * shading does not band. The bolt does not move: it draws once per start,
 * resize, resume or palette change.
 */
export function createScene(
  root: TgpuRoot,
  surface: Surface,
  options: BoltPressOptions,
): BoltPressScene {
  const params = root.createUniform(Params)

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const p = d.vec2f(
        uv.x * FRAME_WIDTH - BOLT_OFFSET_X,
        FRAME_HEIGHT - (1 - uv.y) * params.$.aspect * FRAME_WIDTH,
      )
      if (p.x < BOUNDS.x || p.y < BOUNDS.y || p.x > BOUNDS.z || p.y > BOUNDS.w) {
        return d.vec4f(0, 0, 0, 0)
      }
      const color = deboss(p, params.$.accent, params.$.spark, params.$.dark)

      // Triangular dither of ±1 step per pixel, only where there is color.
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

  let drawn = false
  let drawnWidth = 0
  let drawnHeight = 0
  let palette = options.palette

  return {
    setPalette(next) {
      palette = next
      drawn = false
    },
    frame(frame) {
      const resized = surface.width !== drawnWidth || surface.height !== drawnHeight
      // dt is 0 on the first frame and on the first after a pause: redraw then.
      if (drawn && !resized && frame.dt > 0) return

      params.write({
        aspect: surface.height / surface.width,
        resolution: d.vec2f(surface.width, surface.height),
        accent: d.vec3f(palette.accent[0], palette.accent[1], palette.accent[2]),
        spark: d.vec3f(palette.spark[0], palette.spark[1], palette.spark[2]),
        dark: palette.dark ? 1 : 0,
      })
      pipeline
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame) })
        .draw(3)

      drawnWidth = surface.width
      drawnHeight = surface.height
      drawn = true
    },
  }
}
