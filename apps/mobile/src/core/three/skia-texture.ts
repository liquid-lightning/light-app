import { type SkCanvas, Skia } from 'react-native-skia'
import { texture as textureNode, uv, vec2 } from 'three/tsl'
import { ExternalTexture, type Node, SRGBColorSpace } from 'three/webgpu'

import type { PixelSize } from './types'

export type SkiaTexture = {
  /** For three.js: the texture, and a material color node that samples it. */
  map: ExternalTexture
  /**
   * Samples `map` upright and decodes it from sRGB. Assign it to a node
   * material's `colorNode`; do not use `material.map`, which would show the
   * drawing upside down and skip the decode.
   */
  colorNode: Node<'vec4'>
  /**
   * Draws into the texture with Skia, then submits Skia's work. three samples
   * the result from its next render on. Draw only when the content changes —
   * the texture keeps its pixels between draws.
   */
  draw: (paint: (canvas: SkCanvas) => void) => void
  /** Releases the texture. The material must no longer render with it. */
  dispose: () => void
}

/**
 * A three.js texture drawn by Skia, without a copy: text, paths, charts, or
 * any Skia drawing on a 3D surface.
 *
 * Skia draws straight into a WebGPU texture through
 * `Skia.Surface.MakeFromGPUTexture`, and three wraps the same texture in an
 * `ExternalTexture`. `device` must be Skia's (`getGpuDevice()`): a texture on
 * any other device cannot be shared. Must run on the runtime the scene
 * renders on.
 */
export function createSkiaTexture(device: GPUDevice, { width, height }: PixelSize): SkiaTexture {
  'worklet'
  const gpuTexture = device.createTexture({
    size: [width, height],
    // The canvas format: Skia renders to it natively.
    format: navigator.gpu.getPreferredCanvasFormat(),
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  })
  const surface = Skia.Surface.MakeFromGPUTexture(gpuTexture)
  const canvas = surface.getCanvas()

  const map = new ExternalTexture(gpuTexture)
  map.colorSpace = SRGBColorSpace
  // Two corrections three applies to textures it uploads, but not to one it
  // never uploaded:
  // - Orientation: Skia's first row is the drawing's top, while three's UVs
  //   put v = 1 at the top of a face (it flips images on upload). Sample with
  //   v flipped so the drawing's top lands on the UV top.
  // - Color: Skia writes sRGB-encoded pixels into a non-sRGB format, and the
  //   WebGPU backend only decodes sRGB *formats* on its own.
  // (@types/three declares ColorSpaceNode without its vec4 value type.)
  const upright = vec2(uv().x, uv().y.oneMinus())
  const colorNode = textureNode(map, upright).colorSpaceToWorking(
    SRGBColorSpace,
  ) as unknown as Node<'vec4'>

  return {
    map,
    colorNode,
    draw: paint => {
      paint(canvas)
      // Submits on the shared queue, ahead of three's next render, which is
      // all the ordering sampling needs.
      surface.flush()
    },
    dispose: () => {
      map.dispose()
      // The surface holds a reference to the texture: drop it first.
      surface.dispose()
      gpuTexture.destroy()
    },
  }
}
