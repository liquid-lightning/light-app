import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import type { Synchronizable } from 'react-native-worklets'
import tgpu, { common, type TgpuBindGroup, type TgpuRoot } from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'

import { castOntoLeaf, roundedRectCoverage } from './geometry'

/** What the scene draws from, sent again whenever it changes. Plain data and GPU handles. */
export type DuoPages = {
  /** The page snapshots, one array layer per page, owned by the scene from here on. */
  texture: GPUTexture
  pageCount: number
  canvasSize: readonly [number, number]
  pageOrigin: readonly [number, number]
  pageSize: readonly [number, number]
  radius: number
  perspective: number
  pointsPerPixel: number
  texelsPerPoint: number
}

export type DuoSceneOptions = {
  /** Carousel progress in pages, unbounded: the integer part is the leaving page. */
  progress: Synchronizable<number>
  /** Bumped by every snapshot written, so the scene redraws without the progress moving. */
  contentVersion: Synchronizable<number>
}

/** The running scene, as sent closures see it on the scene worker. */
export type DuoScene = {
  /** Draws from new pages; destroys the texture of the pages it replaces. */
  setPages(pages: DuoPages): void
  frame(frame: Frame): void
  destroy(): void
}

const SurfaceParams = d.struct({
  canvasSize: d.vec2f,
  pageOrigin: d.vec2f,
  pageSize: d.vec2f,
  radius: d.f32,
  perspective: d.f32,
  angle: d.f32,
  pointsPerPixel: d.f32,
  texelsPerPoint: d.f32,
  leavingSlot: d.i32,
  arrivingSlot: d.i32,
})

/** Blur radius per point of lift: the frosted-glass falloff. */
const BLUR_PER_LIFT = 0.09
const BLUR_TAPS = 16
/**
 * The blur reads the mip level whose texels are this many times smaller than
 * its radius: coarse enough that 16 taps cover the disc, fine enough that the
 * texels of that level never show as blocks.
 */
const TAP_SPACING_TEXELS = 4
const GOLDEN_ANGLE = 2.399963229728653
const TAU = 6.283185307179586
/** How dark the leaf gets at full lift, and its cast shadow at most. */
const LIFT_DIMMING = 0.55
const CAST_SHADOW = 0.32
const FULLSCREEN_TRIANGLE_VERTICES = 3

const pagesLayout = tgpu.bindGroupLayout({
  pages: { texture: d.texture2dArray(d.f32) },
})

function positiveModulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor
}

/**
 * The Duo turn, drawn on the GPU: one pass over the page and the space the
 * leaf lifts into.
 *
 * The leaf is a pane of frosted glass hinged down the middle of the page, as
 * on iPhone Duo. The picture does not ride on the glass — it stays where it is
 * on the page, and the glass only decides which picture shows there and how
 * much it is softened: for every pixel a ray from the eye finds the leaf, and
 * the picture under that pixel is blurred and dimmed in proportion to the
 * leaf's height above the page. Its front shows the leaving page, its back the
 * arriving one; outside it, the left half still shows the leaving page and the
 * right half the arriving one, under the leaf's shadow.
 *
 * Draws only when the progress, a snapshot or the pages changed: a frame that
 * draws nothing never takes the canvas texture, so a resting carousel presents
 * nothing and submits nothing.
 */
export function createScene(
  root: TgpuRoot,
  surface: Surface,
  { progress, contentVersion }: DuoSceneOptions,
): DuoScene {
  const params = root.createUniform(SurfaceParams)
  const pageSampler = root.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    mipmapFilter: 'linear',
    // Past the page the lifted glass still needs a picture to soften: mirroring
    // continues it, clamping would smear the edge row into stripes.
    addressModeU: 'mirror-repeat',
    addressModeV: 'mirror-repeat',
  })

  const samplePage = (slot: number, point: d.v2f, level: number) => {
    'use gpu'
    const uv = point.div(params.$.pageSize)
    return std.textureSampleLevel(pagesLayout.$.pages, pageSampler.$, uv, d.i32(slot), level).xyz
  }

  // A disc of taps on a Vogel spiral, read from the mip level whose texels
  // match the tap spacing, so a wide blur stays smooth with few taps. The
  // spiral turns by a per-pixel random angle, which trades the pattern's
  // structure for fine grain — the frost of the glass.
  const samplePageBlurred = (slot: number, point: d.v2f, radiusPoints: number) => {
    'use gpu'
    const radiusTexels = radiusPoints * params.$.texelsPerPoint
    if (radiusTexels < 0.75) {
      return samplePage(slot, point, d.f32(0))
    }
    const level = std.max(std.log2(radiusTexels / TAP_SPACING_TEXELS), 0)
    const jitter = std.fract(std.sin(std.dot(point, d.vec2f(12.9898, 78.233))) * 43758.5453) * TAU
    let sum = d.vec3f(0)
    for (let tap = 0; tap < BLUR_TAPS; tap++) {
      const distance = std.sqrt((d.f32(tap) + 0.5) / BLUR_TAPS) * radiusPoints
      const turn = d.f32(tap) * GOLDEN_ANGLE + jitter
      const offset = d.vec2f(std.cos(turn), std.sin(turn)).mul(distance)
      sum = sum.add(samplePage(slot, point.add(offset), level))
    }
    return sum.div(BLUR_TAPS)
  }

  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const p = params.$
      const point = uv.mul(p.canvasSize).sub(p.pageOrigin)
      const hingeX = p.pageSize.x * 0.5
      const offset = point.x - hingeX

      // The pages lying flat: the left half of the leaving page, the right
      // half of the arriving one.
      const pageCoverage = roundedRectCoverage(point, p.pageSize, p.radius, p.pointsPerPixel)
      let flatSlot = p.arrivingSlot
      if (offset < 0) {
        flatSlot = p.leavingSlot
      }
      // The leaf shades the half it hangs over, darkest along the hinge and
      // when it stands upright.
      const cosine = std.cos(p.angle)
      const underLeaf = std.select(d.f32(0), d.f32(1), offset * cosine > 0)
      const shadow =
        CAST_SHADOW * std.sin(p.angle) * underLeaf * std.exp(-std.abs(offset) / (hingeX * 0.45))
      const flat = samplePage(flatSlot, point, d.f32(0)).mul(1 - shadow)

      const leaf = castOntoLeaf(
        point,
        p.pageSize,
        p.radius,
        p.pointsPerPixel,
        p.angle,
        p.perspective,
      )
      let leafSlot = p.leavingSlot
      if (cosine < 0) {
        leafSlot = p.arrivingSlot
      }
      // Frosted glass: the higher above the page, the softer and darker the
      // picture seen through it.
      const liftShare = leaf.lift / hingeX
      const glass = samplePageBlurred(leafSlot, point, leaf.lift * BLUR_PER_LIFT).mul(
        1 - LIFT_DIMMING * std.sqrt(liftShare),
      )

      // Premultiplied: the glass over the flat page over nothing.
      const color = glass.mul(leaf.coverage).add(flat.mul(pageCoverage * (1 - leaf.coverage)))
      const alpha = leaf.coverage + pageCoverage * (1 - leaf.coverage)
      return d.vec4f(color, alpha)
    },
    targets: { format: surface.format },
  })

  let pages: DuoPages | undefined
  let bindGroup: TgpuBindGroup<(typeof pagesLayout)['entries']> | undefined
  let pagesChanged = false
  let drawnProgress = Number.NaN
  let drawnVersion = -1

  return {
    setPages(next) {
      if (pages && pages.texture !== next.texture) pages.texture.destroy()
      pages = next
      bindGroup = root.createBindGroup(pagesLayout, {
        pages: next.texture.createView({ dimension: '2d-array' }),
      })
      params.patch({
        canvasSize: d.vec2f(...next.canvasSize),
        pageOrigin: d.vec2f(...next.pageOrigin),
        pageSize: d.vec2f(...next.pageSize),
        radius: next.radius,
        perspective: next.perspective,
        pointsPerPixel: next.pointsPerPixel,
        texelsPerPoint: next.texelsPerPoint,
      })
      pagesChanged = true
    },

    frame(frame) {
      if (!pages || !bindGroup) return
      const current = progress.getDirty()
      const version = contentVersion.getDirty()
      // `dt` is 0 on the first frame and the first after a pause, when the
      // canvas may have lost its picture.
      const unchanged = current === drawnProgress && version === drawnVersion && !pagesChanged
      if (unchanged && frame.dt > 0) return
      drawnProgress = current
      drawnVersion = version
      pagesChanged = false

      const leaving = Math.floor(current)
      params.patch({
        angle: (current - leaving) * Math.PI,
        leavingSlot: positiveModulo(leaving, pages.pageCount),
        arrivingSlot: positiveModulo(leaving + 1, pages.pageCount),
      })
      pipeline
        .with(bindGroup)
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame), clearValue: [0, 0, 0, 0] })
        .draw(FULLSCREEN_TRIANGLE_VERTICES)
    },

    destroy() {
      pages?.texture.destroy()
    },
  }
}
