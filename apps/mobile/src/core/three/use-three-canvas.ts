import { useRef } from 'react'
import type { CanvasRef } from 'react-native-webgpu'

import { requestDedicatedGpuDevice, useGpuDevice } from '@/core/gpu/device'

import type { ThreeHostOptions, ThreeSceneFactory } from './types'
import { useThreeHost } from './use-three-host'

export type ThreeCanvasOptions = ThreeHostOptions & {
  /**
   * `'dedicated'` (default) renders on a device of its own, isolated from
   * Skia's queue and lock. `'skia'` renders on Skia's device — required only
   * when the scene samples textures Skia draws (`createSkiaTexture`).
   */
  device?: 'dedicated' | 'skia'
}

/**
 * Renders a three.js scene straight into a react-native-webgpu `<Canvas>` —
 * the default way to show 3D, and the cheapest: one render, one present, no
 * Skia in between.
 *
 * The canvas is a native layer of its own, composited by the OS like any
 * view, so React Native views and Skia canvases can sit above or below it
 * without any texture sharing.
 *
 * Every frame renders on the three.js runtime, driven by the display, and
 * pauses while the screen is unfocused, the app is in the background, or
 * `active` is false.
 *
 * ```tsx
 * const { ref, onLayout } = useThreeCanvas(makeScene)
 * return <Canvas ref={ref} onLayout={onLayout} style={{ flex: 1 }} />
 * ```
 *
 * Must be used inside a navigation screen.
 */
export function useThreeCanvas(makeScene: ThreeSceneFactory, options: ThreeCanvasOptions = {}) {
  const ref = useRef<CanvasRef>(null)
  const deviceKind = options.device ?? 'dedicated'
  const skiaDevice = useGpuDevice()

  const { onLayout, invalidate } = useThreeHost(
    makeScene,
    options,
    () => {
      const context = ref.current?.getContext('webgpu')
      if (!context) return null
      if (deviceKind === 'skia') return { device: skiaDevice, output: { kind: 'canvas', context } }
      return requestDedicatedGpuDevice().then(device => ({
        device,
        output: { kind: 'canvas', context },
      }))
    },
    deviceKind === 'skia' ? skiaDevice : deviceKind,
  )

  return { ref, onLayout, invalidate }
}
