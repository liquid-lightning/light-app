import { type SkGraphiteContext, type SkImage, Skia } from 'react-native-skia'
import type { RNCanvasContext } from 'react-native-webgpu'
import type { Synchronizable } from 'react-native-worklets'
import { WebGPURenderer } from 'three/webgpu'

import { createOffscreenTarget } from './offscreen-target'
import type {
  PixelSize,
  ThreeRendererOptions,
  ThreeSceneContext,
  ThreeSceneFactory,
  ThreeSkiaScene,
} from './types'

/** Where a scene's frames go. */
export type ThreeSceneOutput =
  /** A WebGPU `<Canvas>`: three renders into its surface and presents it. */
  | { kind: 'canvas'; context: RNCanvasContext }
  /** A `SkiaGraphiteView`: three renders offscreen and Skia draws the frame. */
  | { kind: 'skia'; graphite: SkGraphiteContext }

export type ThreeSceneSpec = {
  id: number
  device: GPUDevice
  output: ThreeSceneOutput
  /** The view's layout size, in points. */
  view: PixelSize
  pixelRatio: number
  renderer: ThreeRendererOptions
  frameloop: 'always' | 'demand'
  precompile: boolean
  makeScene: ThreeSceneFactory<ThreeSkiaScene>
  /** Read every frame: frames are skipped while it is false. */
  visible: Synchronizable<boolean>
  /** Bumped by `invalidate()`; a `'demand'` scene renders when it changes. */
  invalidation: Synchronizable<number>
}

type HostedScene = { stop: () => void }

type HostScope = { __threeScenes?: Map<number, HostedScene> }

/** A long stall (a dropped frame, a pause) advances scene time by at most this. */
const MAX_DELTA_SECONDS = 0.1

/**
 * Recordings a `SkiaGraphiteView` may have queued before the scene skips a
 * frame: the view never drops a late recording, so a GPU-bound scene that kept
 * recording would grow the queue, its latency, and its memory. The same budget
 * as Skia's declarative `<Canvas>`.
 */
const MAX_PENDING_FRAMES = 2

function getHostedScenes() {
  'worklet'
  const scope = globalThis as unknown as HostScope
  scope.__threeScenes ??= new Map()
  return scope.__threeScenes
}

/** Where a scene's frames go: a present, or a Skia recording. */
type FrameOutput = {
  /** Whether the output can take another frame now. */
  ready: () => boolean
  /** Hands a rendered frame to the output. */
  show: (scene: ThreeSkiaScene) => void
  /** Releases what the output holds. Runs after the renderer is disposed. */
  release: () => void
}

function makeFrameOutput(output: ThreeSceneOutput, frame: SkImage | undefined): FrameOutput {
  'worklet'
  if (output.kind === 'canvas') {
    const { context } = output
    return {
      ready: () => true,
      // React Native never presents for you; it runs on this thread.
      show: () => context.present(),
      // Drops the context's device reference and drawing buffer now, instead
      // of whenever this runtime next collects garbage.
      release: () => context.unconfigure(),
    }
  }

  const { graphite } = output
  const image = frame as SkImage
  const paint = Skia.Paint()
  const source = Skia.XYWHRect(0, 0, image.width(), image.height())

  return {
    ready: () => graphite.pendingFrames < MAX_PENDING_FRAMES,
    show: scene => {
      const view = { width: graphite.width, height: graphite.height }
      const canvas = graphite.beginRecording()
      if (scene.draw) {
        scene.draw(canvas, image, view)
      } else {
        canvas.drawImageRect(image, source, Skia.XYWHRect(0, 0, view.width, view.height), paint)
      }
      // Both libraries submit on the same queue, in order, so Skia samples the
      // texture after three has drawn into it.
      const recording = graphite.finishRecording()
      graphite.submit(recording)
      // The view keeps its own reference until it presents. Left to the
      // garbage collector, every recording would also keep the view's
      // recorder and its GPU buffers alive on an otherwise idle runtime.
      recording.dispose()
    },
    // The context owns the view's recorder and its caches (blur layers
    // included), which otherwise outlive the view until garbage collection.
    release: () => {
      paint.dispose()
      graphite.dispose()
    },
  }
}

/**
 * Builds a scene and renders it until {@link stopThreeScene}. Runs on the
 * three.js runtime, which owns everything it creates: the renderer, the scene,
 * the GPU resources, and every frame.
 *
 * The order of every step is load-bearing:
 * 1. Size the drawing buffer before the renderer reads it.
 * 2. Hand the renderer the device. Left out, three requests a device of its
 *    own, out of reach for teardown and for texture sharing.
 * 3. `await renderer.init()` before building: in r186 `render()` throws on an
 *    uninitialised renderer.
 * 4. Optionally compile every pipeline before the first frame.
 * 5. Render on three's animation loop, which the runtime drives from the
 *    display (`core/gpu/frame-driver.ts`).
 * 6. Tear down in reverse: stop the loop, release the scene, dispose the
 *    renderer — `dispose()` is what stops three's internal frame callback —
 *    then the Skia image, then the texture it samples, and once the renderer
 *    has finished disposing, the output: the canvas context is unconfigured,
 *    the Graphite context disposed.
 *
 * An exception escaping this runtime's event loop aborts the app, so every
 * stage catches its own and stops the scene instead.
 */
export function startThreeScene(spec: ThreeSceneSpec) {
  'worklet'
  const { id, device, output, view, pixelRatio, visible, invalidation } = spec
  const size = {
    width: Math.max(1, Math.floor(view.width * pixelRatio)),
    height: Math.max(1, Math.floor(view.height * pixelRatio)),
  }
  const scenes = getHostedScenes()

  let renderer: WebGPURenderer | undefined
  let target: ReturnType<typeof createOffscreenTarget> | undefined
  let frame: SkImage | undefined
  let frameOutput: FrameOutput | undefined
  let built: ThreeSkiaScene | undefined
  let starting = true
  let stopRequested = false
  let tornDown = false

  const tearDown = () => {
    if (tornDown) return
    tornDown = true
    scenes.delete(id)
    void renderer?.setAnimationLoop(null)
    built?.dispose?.()
    const disposed = renderer?.dispose() ?? Promise.resolve()
    // An image holds its own reference to the texture it wraps, but
    // `destroy()` frees the texture regardless: drop the image first.
    frame?.dispose()
    target?.texture.destroy()
    // The renderer is still using the output until its dispose completes.
    void disposed
      .then(() => frameOutput?.release())
      .catch((error: unknown) => console.error('[three] Scene teardown failed', error))
  }

  const fail = (stage: string, error: unknown) => {
    console.error(`[three] Scene ${stage} failed; stopping it`, error)
    tearDown()
  }

  scenes.set(id, {
    // While setup is still awaiting, the setup chain tears down when it
    // resumes; disposing a renderer mid-`init()` is not safe.
    stop: () => {
      stopRequested = true
      if (!starting) tearDown()
    },
  })

  try {
    if (output.kind === 'canvas') {
      // `context.canvas` is the native canvas, whose drawing buffer is not
      // scaled to the pixel ratio unless set.
      const canvas = output.context.canvas as unknown as PixelSize
      canvas.width = size.width
      canvas.height = size.height
      // The renderer configures the context itself; configuring it here too
      // would conflict.
      renderer = new WebGPURenderer({
        ...spec.renderer,
        canvas: output.context.canvas as HTMLCanvasElement,
        context: output.context,
        device,
      })
    } else {
      target = createOffscreenTarget(device, size)
      renderer = new WebGPURenderer({
        ...spec.renderer,
        canvas: target.canvas,
        context: target.context,
        device,
      })
      // References the texture, so it always shows three's latest render:
      // created once, drawn every frame. A fresh image per frame would charge
      // the full texture size to the GC of every runtime it reaches.
      frame = Skia.Image.MakeFromGPUTexture(target.texture)
    }
  } catch (error) {
    fail('setup', error)
    return
  }

  const activeRenderer = renderer
  const context: ThreeSceneContext = { renderer: activeRenderer, device, size, pixelRatio }
  const frames = makeFrameOutput(output, frame)
  frameOutput = frames

  activeRenderer
    .init()
    .then(() => (stopRequested ? undefined : spec.makeScene(context)))
    .then(scene => {
      built = scene
      if (!scene || stopRequested || !spec.precompile) return
      return activeRenderer.compileAsync(scene.scene, scene.camera)
    })
    .then(() => {
      starting = false
      const scene = built
      if (!scene || stopRequested) return tearDown()

      let elapsed = 0
      let lastTime = -1
      let renderedInvalidation = -1

      void activeRenderer.setAnimationLoop((time: number) => {
        if (!visible.getDirty()) {
          // Resume without counting the time spent hidden.
          lastTime = -1
          return
        }
        // Skipped frames still count as time passing, so motion stays smooth.
        if (!frames.ready()) return
        if (spec.frameloop === 'demand') {
          const requested = invalidation.getDirty()
          if (requested === renderedInvalidation) return
          renderedInvalidation = requested
        }

        const delta = lastTime < 0 ? 0 : Math.min((time - lastTime) / 1000, MAX_DELTA_SECONDS)
        lastTime = time
        elapsed += delta

        try {
          scene.update?.(elapsed, delta)
          if (scene.render) scene.render()
          else activeRenderer.render(scene.scene, scene.camera)
          frames.show(scene)
        } catch (error) {
          fail('frame', error)
        }
      })
    })
    .catch((error: unknown) => {
      starting = false
      fail('setup', error)
    })
}

/** Stops a scene started by {@link startThreeScene}. Runs on the three.js runtime. */
export function stopThreeScene(id: number) {
  'worklet'
  getHostedScenes().get(id)?.stop()
}
