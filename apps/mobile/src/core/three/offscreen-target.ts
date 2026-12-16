import type { PixelSize } from './types'

/**
 * A `GPUCanvasContext` stand-in that renders offscreen, into one texture.
 *
 * `WebGPURenderer` only renders through a canvas context. This one hands out
 * the same texture every frame, so whatever three drew stays readable after
 * the frame — by Skia, once wrapped with `Skia.Image.MakeFromGPUTexture`.
 * For that the texture must live on Skia's device and carry `TEXTURE_BINDING`.
 *
 * Nothing is presented: whoever samples the texture owns the screen.
 */
export function createOffscreenTarget(device: GPUDevice, { width, height }: PixelSize) {
  'worklet'
  // With no render target set, three renders in the preferred canvas format.
  const format = navigator.gpu.getPreferredCanvasFormat()
  const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
  const texture = device.createTexture({ size: [width, height], format, usage })
  // three sizes its drawing buffer from the canvas.
  const canvas = { width, height } as unknown as HTMLCanvasElement

  const context: GPUCanvasContext = {
    __brand: 'GPUCanvasContext',
    canvas,
    // The texture is allocated up front; the renderer's configure call has
    // nothing left to set.
    configure: () => undefined,
    unconfigure: () => undefined,
    getConfiguration: () => ({
      device,
      format,
      usage,
      viewFormats: [],
      colorSpace: 'srgb' as const,
      toneMapping: { mode: 'standard' as const },
      alphaMode: 'opaque' as const,
    }),
    getCurrentTexture: () => texture,
  }

  return { canvas, context, texture }
}
