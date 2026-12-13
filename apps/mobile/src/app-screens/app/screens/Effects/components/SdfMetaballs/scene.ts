import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { opSmoothUnion, sdDisk } from '@typegpu/sdf'
import { common, type TgpuRoot } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

const MetaballParams = d.struct({
  resolution: d.vec2f,
  time: d.f32,
})

const BALL_COUNT = 5
const FULLSCREEN_TRIANGLE_VERTICES = 3

/**
 * Five discs orbiting a common centre, merged by `opSmoothUnion` so they fuse
 * and separate like liquid. Shaded by distance rather than filled flat, which
 * is what makes the seams between merging balls visible.
 */
export function createScene(root: TgpuRoot, surface: Surface) {
  const params = root.createUniform(MetaballParams)

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const time = params.$.time
      const aspect = params.$.resolution.x / std.max(params.$.resolution.y, 1)
      const pos = d.vec2f((uv.x - 0.5) * aspect, uv.y - 0.5)

      // Each ball rides its own orbit; the prime-ish frequencies stop the
      // whole cluster from resynchronising into a visible loop.
      let field = sdDisk(pos, 0.12)

      for (let i = 0; i < BALL_COUNT; i++) {
        const phase = time * (0.3 + d.f32(i) * 0.11) + d.f32(i) * 1.7
        const radius = 0.18 + std.sin(time * 0.4 + d.f32(i)) * 0.06
        const orbit = 0.16 + d.f32(i) * 0.05
        const centre = d.vec2f(std.cos(phase) * orbit, std.sin(phase * 1.3) * orbit)

        field = opSmoothUnion(field, sdDisk(pos.sub(centre), radius), 0.14)
      }

      // Inside the surface, shade by depth so the fused seams stay legible.
      const depth = std.clamp(-field * 6, 0, 1)
      const core = d.vec3f(0.35, 0.78, 0.98)
      const rim = d.vec3f(0.55, 0.2, 0.85)
      const body = std.mix(rim, core, depth)

      // A thin bright band exactly on the zero isoline.
      const edge = std.smoothstep(0.02, 0, std.abs(field)) * 0.6
      const inside = 1 - std.smoothstep(0, 0.015, field)

      const color = body.mul(inside).add(d.vec3f(edge))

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
