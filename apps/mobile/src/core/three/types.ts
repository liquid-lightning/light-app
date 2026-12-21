import type { SkCanvas, SkImage, SkSize } from 'react-native-skia'
import type { Camera, Object3D, WebGPURenderer, WebGPURendererParameters } from 'three/webgpu'

/** A size in physical pixels. */
export type PixelSize = { width: number; height: number }

/** What a scene factory is given, on the three.js runtime. */
export type ThreeSceneContext = {
  renderer: WebGPURenderer
  /** The device the renderer draws with; create textures for the scene on it. */
  device: GPUDevice
  /** The drawing buffer, in physical pixels. Use it for the camera's aspect. */
  size: PixelSize
  /** Drawing-buffer pixels per layout point. */
  pixelRatio: number
}

export type ThreeScene = {
  scene: Object3D
  camera: Camera
  /**
   * Runs before each rendered frame. `seconds` is scene time: it only advances
   * on rendered frames, so a scene resumes where it paused. `deltaSeconds` is
   * capped, so a long stall never jumps the simulation ahead.
   */
  update?: (seconds: number, deltaSeconds: number) => void
  /**
   * Renders the frame in place of `renderer.render(scene, camera)`, such as
   * through a `RenderPipeline` for post-processing. Runs after `update`.
   */
  render?: () => void
  /** Releases what the factory allocated. Runs before the renderer is disposed. */
  dispose?: () => void
}

/** A scene whose frames are drawn by Skia, which can draw over them. */
export type ThreeSkiaScene = ThreeScene & {
  /**
   * Draws one frame of the view. `frame` is three's output, in physical
   * pixels; `view` is the view size in points, which is the canvas's
   * coordinate space. Defaults to drawing `frame` over the whole view.
   */
  draw?: (canvas: SkCanvas, frame: SkImage, view: SkSize) => void
}

/**
 * Builds a scene once the renderer exists. Must be a worklet: it runs on the
 * three.js runtime, as does everything it returns. Declare it at module level
 * so its identity is stable — the scene rebuilds whenever the factory changes.
 *
 * May return a promise, for scenes that load assets first.
 */
export type ThreeSceneFactory<TScene extends ThreeScene = ThreeScene> = (
  context: ThreeSceneContext,
) => TScene | Promise<TScene>

/**
 * Renderer settings that cross to the three.js runtime as plain data. The
 * canvas, context, and device are supplied by the host.
 */
export type ThreeRendererOptions = Pick<
  WebGPURendererParameters,
  'alpha' | 'antialias' | 'samples' | 'outputBufferType' | 'depth' | 'stencil'
>

export type ThreeHostOptions = {
  /**
   * Drawing-buffer pixels per layout point. Defaults to the screen's ratio
   * capped at 2: a 3× buffer costs 2.25× the pixels of a 2× one for detail few
   * people can see. Go lower for soft or blurred content.
   */
  pixelRatio?: number
  /** Defaults to `{ antialias: true }`. */
  renderer?: ThreeRendererOptions
  /**
   * `'always'` renders every display frame while visible. `'demand'` renders
   * the first frame, then only after `invalidate()` — for scenes that change
   * on interaction, not over time.
   */
  frameloop?: 'always' | 'demand'
  /**
   * Compiles every pipeline the scene needs (`renderer.compileAsync`) before
   * its first frame, so shaders do not compile mid-animation. Defaults to
   * `false`: on Skia's device it left the output black on iOS (three r186,
   * react-native-webgpu 0.10.5) while frames kept rendering. Verified to work
   * on a dedicated device.
   */
  precompile?: boolean
  /**
   * An extra visibility condition only the caller knows, such as the surface
   * being scrolled off screen or covered. Focus and app state are handled.
   */
  active?: boolean
}
