import { type CreateScene, type Scene, useScene } from '@typegpu/kit/native/react'
import { worker, type WorkerRuntime } from '@typegpu/kit/native/runtimes'
import { useEffect } from 'react'

import { logger } from '@/core/logging'

import { useGpuDevice } from './device'
import { useRenderVisibility } from './use-render-visibility'

export type GpuSceneOptions = {
  /**
   * Caps drawing-buffer pixels per layout point; the screen's own ratio is the
   * ceiling. Choose it from the content: 1 for soft gradients and noise, 1.5
   * for sharp SDF edges, 2 for 3D (the default).
   */
  maxPixelRatio?: number
  /** Defaults to `'opaque'`. `'premultiplied'` shows what is behind the canvas. */
  alphaMode?: GPUCanvasAlphaMode
  /**
   * An extra visibility condition only the caller knows, such as the surface
   * being scrolled off screen or covered. Focus and app state are handled.
   */
  active?: boolean
}

let sceneRuntime: WorkerRuntime | undefined

/**
 * One worker for every scene. Worklets cannot destroy a runtime, and kit's
 * default makes one per mounted component, so every opening of a screen would
 * leave a runtime behind.
 */
function getSceneRuntime(): WorkerRuntime {
  sceneRuntime ??= worker({ name: 'gpu-scenes' })
  return sceneRuntime
}

/**
 * Hosts a TypeGPU Kit scene on a react-native-webgpu `<Canvas>`: kit's
 * `useScene`, on the app's scene worker and Skia's device, paused while the
 * screen is unfocused, the app is in the background, or `active` is false.
 *
 * `createScene` must be the worklet wrapper from the effect's
 * `scene.worklet.ts`, which Babel forwards to the worker by file name.
 *
 * ```tsx
 * const { canvas } = useGpuScene(flowFieldScene, {}, { maxPixelRatio: 1, active })
 * return <Canvas {...canvas} style={style} />
 * ```
 *
 * Must be used inside a navigation screen.
 */
export function useGpuScene<Options extends object, S extends Scene>(
  createScene: CreateScene<Options, S>,
  options: Options,
  { maxPixelRatio, alphaMode, active }: GpuSceneOptions = {},
) {
  const visible = useRenderVisibility(active)
  // A new device after Skia replaced a lost one restarts the scene on it.
  const device = useGpuDevice()

  const handle = useScene(createScene, options, {
    on: getSceneRuntime(),
    device,
    paused: !visible,
    ...(maxPixelRatio === undefined ? {} : { maxPixelRatio }),
    ...(alphaMode === undefined ? {} : { alphaMode }),
  })

  const { error } = handle
  useEffect(() => {
    if (error) logger.error('[gpu] Scene stopped', { scene: createScene.name, error })
  }, [error, createScene])

  return handle
}
