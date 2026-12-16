import { useRef } from 'react'
import type { SkiaGraphiteViewRef } from 'react-native-skia'

import { useGpuDevice } from '@/core/gpu/device'

import type { ThreeHostOptions, ThreeSceneFactory, ThreeSkiaScene } from './types'
import { useThreeHost } from './use-three-host'

/**
 * Renders a three.js scene inside a `SkiaGraphiteView`, so Skia draws each
 * frame and can process it: clip or mask it, blur behind a panel over it, run
 * a runtime shader on it, or mix it with Skia paths and text. The scene's
 * `draw` composes the frame; without one, the frame fills the view.
 *
 * Use it only when Skia must read three's pixels. To merely put UI over a 3D
 * scene, layer views over {@link useThreeCanvas} instead: this path renders
 * three offscreen and has Skia draw that again, on Skia's device and lock.
 *
 * three renders on Skia's device into a texture Skia wraps as an image once,
 * without a copy. Each frame, three's render and the Skia recording both run
 * on the three.js runtime; the view presents on the main thread at the next
 * display frame.
 *
 * Rendering pauses while the screen is unfocused, the app is in the
 * background, or `active` is false. That is required here, not just thrifty:
 * a hidden `SkiaGraphiteView` never drops a recording, and a backlog replays
 * on the main thread when it shows again.
 *
 * ```tsx
 * const { ref, onLayout } = useThreeSkiaView(makeScene)
 * return (
 *   <SkiaGraphiteView ref={ref} onLayout={onLayout} android={{ opaque: true }} style={{ flex: 1 }} />
 * )
 * ```
 *
 * Must be used inside a navigation screen.
 */
export function useThreeSkiaView(
  makeScene: ThreeSceneFactory<ThreeSkiaScene>,
  options: ThreeHostOptions = {},
) {
  const ref = useRef<SkiaGraphiteViewRef>(null)
  const device = useGpuDevice()

  const { onLayout, invalidate } = useThreeHost(
    makeScene,
    options,
    () => {
      const view = ref.current
      if (!view) return null
      return { device, output: { kind: 'skia', graphite: view.getContext() } }
    },
    device,
  )

  return { ref, onLayout, invalidate }
}
