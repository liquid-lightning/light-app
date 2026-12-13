import { installWebGPU } from 'react-native-webgpu'

/**
 * Gives a worklet runtime what three.js expects from a browser window.
 *
 * Worklet runtimes start bare. The main JS runtime gets these from React
 * Native and react-native-webgpu at startup; nothing installs them elsewhere.
 * Each line fixes a failure seen with three r186:
 *
 * - `installWebGPU()` — `navigator.gpu` and the `GPUTextureUsage`-style flag
 *   constants. Without them three cannot configure a context or allocate its
 *   render targets.
 * - `self` — three's internal frame loop reads `self.requestAnimationFrame`
 *   once, when the renderer is constructed. React Native defines `self` on the
 *   main runtime only.
 * - `GPURenderBundleEncoder` — three tests `pass instanceof
 *   GPURenderBundleEncoder` on every draw. react-native-webgpu installs the
 *   `GPU*` interface objects on the main runtime only, so on a worklet runtime
 *   the bare name throws a `ReferenceError` and the first frame aborts. Every
 *   WebGPU object's prototype carries its interface name as
 *   `Symbol.toStringTag`, which keeps the stand-in's check exact.
 *
 * Runs once, as the three.js runtime's initializer.
 */
export function installThreeEnvironment() {
  'worklet'
  installWebGPU()

  const scope = globalThis as unknown as Record<string, unknown>
  scope.self ??= globalThis
  scope.GPURenderBundleEncoder ??= {
    [Symbol.hasInstance]: (value: unknown) =>
      Object.prototype.toString.call(value) === '[object GPURenderBundleEncoder]',
  }
}
