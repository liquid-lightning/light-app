import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { randf } from '@typegpu/noise'
import { common, type TgpuRoot } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

/** Colours as linear `[r, g, b]` in 0–1: plain data, so it crosses runtimes. */
export type Gradient = {
  start: readonly [number, number, number]
  end: readonly [number, number, number]
  /** Grain amount. 0 is a clean ramp, 0.06 is a subtle tooth, 0.15 is coarse. */
  grain: number
}

// These keys become WGSL identifiers, so they must dodge reserved words —
// `from` is one, which is why the colour fields are not named after the props.
const GradientParams = d.struct({
  startColor: d.vec3f,
  endColor: d.vec3f,
  grain: d.f32,
})

/** The running scene, as sent closures see it on the scene worker. */
export type NoiseGradientScene = {
  setGradient(gradient: Gradient): void
  frame(frame: Frame): void
}

const FULLSCREEN_TRIANGLE_VERTICES = 3

/**
 * A diagonal ramp with static per-pixel grain.
 *
 * Deliberately still. Grain reseeded per frame reads as flicker rather than as
 * texture, and a moving background competes with the content in front of it —
 * the grain is here to break up banding, not to animate. So it draws only when
 * something changed: the gradient, the size, or the canvas after a pause. A
 * frame that draws nothing never takes the canvas texture, so nothing is
 * presented and no GPU work is submitted.
 */
export function createScene(
  root: TgpuRoot,
  surface: Surface,
  initial: Gradient,
): NoiseGradientScene {
  const params = root.createUniform(GradientParams)

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const t = std.clamp((uv.x + uv.y) * 0.5, 0, 1)
      const base = std.mix(params.$.startColor, params.$.endColor, t)

      // Seeded from the pixel's own uv, so the pattern is fixed to the surface
      // instead of resampling every frame.
      randf.seed2(uv)
      const noise = (randf.sample() - 0.5) * params.$.grain

      return d.vec4f(base.add(d.vec3f(noise)), 1)
    },
    targets: { format: surface.format },
  })

  let changed = true
  const setGradient = ({ start, end, grain }: Gradient) => {
    params.write({ startColor: d.vec3f(...start), endColor: d.vec3f(...end), grain })
    changed = true
  }
  setGradient(initial)

  let drawnWidth = 0
  let drawnHeight = 0

  return {
    setGradient,

    frame(frame: Frame) {
      // `dt` is 0 on the first frame and the first after a pause, when the
      // canvas may have lost its picture.
      const resized = surface.width !== drawnWidth || surface.height !== drawnHeight
      if (!changed && !resized && frame.dt > 0) return
      changed = false
      drawnWidth = surface.width
      drawnHeight = surface.height

      pipeline
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame) })
        .draw(FULLSCREEN_TRIANGLE_VERTICES)
    },
  }
}
