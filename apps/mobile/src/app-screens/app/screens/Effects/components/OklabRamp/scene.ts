import { oklabToRgb, rgbToOklab } from '@typegpu/color'
import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { common, type TgpuRoot } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

const FULLSCREEN_TRIANGLE_VERTICES = 3

/**
 * A side-by-side proof that interpolating colour in sRGB is wrong.
 *
 * Both halves ramp between the same two endpoints. The top interpolates the
 * raw sRGB triples and passes through a desaturated grey sag in the middle;
 * the bottom converts to Oklab first, interpolates there, and converts back,
 * holding chroma across the whole sweep.
 */
export function createScene(root: TgpuRoot, surface: Surface) {
  const time = root.createUniform(d.f32)

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      // Endpoints rotate slowly so the difference shows across many hue pairs
      // rather than one flattering example.
      const shift = time.$ * 0.15
      const start = d.vec3f(
        0.5 + std.sin(shift) * 0.45,
        0.2 + std.sin(shift + 2.1) * 0.18,
        0.75 + std.sin(shift + 4.2) * 0.22,
      )
      const end = d.vec3f(
        0.95 + std.sin(shift + 3.1) * 0.04,
        0.75 + std.sin(shift + 1.4) * 0.2,
        0.15 + std.sin(shift + 5.5) * 0.12,
      )

      const t = std.clamp(uv.x, 0, 1)

      // Naive: interpolate the sRGB triples directly.
      const naive = std.mix(start, end, t)

      // Perceptual: interpolate in Oklab, then convert back.
      const perceptual = oklabToRgb(std.mix(rgbToOklab(start), rgbToOklab(end), t))

      // A hard split with a thin seam, so the two are compared on the same
      // sweep rather than from memory.
      const isLower = std.step(0.5, uv.y)
      const seam = std.smoothstep(0.004, 0, std.abs(uv.y - 0.5))

      const color = std.mix(naive, perceptual, isLower).add(d.vec3f(seam * 0.35))

      return d.vec4f(color, 1)
    },
    targets: { format: surface.format },
  })

  return {
    frame(frame: Frame) {
      time.write(frame.time)
      pipeline
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame) })
        .draw(FULLSCREEN_TRIANGLE_VERTICES)
    },
  }
}
