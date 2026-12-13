import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { perlin3d } from '@typegpu/noise'
import { common, type TgpuRoot } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

const FlowParams = d.struct({
  resolution: d.vec2f,
  time: d.f32,
})

const ADVECTION_STEPS = 12
const TAU = 6.283185307179586
const FULLSCREEN_TRIANGLE_VERTICES = 3

/**
 * Perlin noise read as a direction field rather than a height field.
 *
 * Each pixel walks backwards along the flow for a fixed number of steps; how
 * far it travels becomes the shading. Neighbouring pixels that fall into the
 * same current travel together, which is what draws the streamlines.
 */
export function createScene(root: TgpuRoot, surface: Surface) {
  const params = root.createUniform(FlowParams)

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const time = params.$.time
      const aspect = params.$.resolution.x / std.max(params.$.resolution.y, 1)
      const pos = d.vec2f((uv.x - 0.5) * aspect, uv.y - 0.5)

      // Walk the field backwards, accumulating how far the pixel drifted.
      let cursor = pos.mul(2.4)
      let travelled = d.f32(0)

      for (let step = 0; step < ADVECTION_STEPS; step++) {
        // The third axis is time, so the field itself evolves instead of the
        // pattern merely scrolling across a static field.
        const angle = perlin3d.sample(d.vec3f(cursor, time * 0.12)) * TAU
        const direction = d.vec2f(std.cos(angle), std.sin(angle))

        cursor = cursor.add(direction.mul(0.045))
        travelled = travelled + std.abs(angle) * 0.02
      }

      const drift = std.length(cursor.sub(pos.mul(2.4)))

      // Banding turns a smooth drift into discrete streamlines.
      const bands = std.fract(travelled * 1.6 - time * 0.25)
      const line = std.smoothstep(0.45, 0.5, bands) * std.smoothstep(0.92, 0.6, drift * 3)

      const deep = d.vec3f(0.04, 0.05, 0.12)
      const glow = d.vec3f(0.22, 0.85, 0.72)
      const hot = d.vec3f(0.95, 0.72, 0.28)

      const base = std.mix(deep, glow, std.clamp(drift * 2.2, 0, 1))
      const color = std.mix(base, hot, line * 0.85)

      return d.vec4f(color, 1)
    },
    targets: { format: surface.format },
  })

  return {
    frame(frame: Frame) {
      params.write({
        resolution: d.vec2f(surface.width, surface.height),
        time: frame.time,
      })
      pipeline
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame) })
        .draw(FULLSCREEN_TRIANGLE_VERTICES)
    },
  }
}
