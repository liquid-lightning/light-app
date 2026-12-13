// Hermes has TextEncoder but no TextDecoder, which three.js uses to load
// assets (FileLoader, and every loader built on it such as GLTFLoader). Only
// fills in globals that are missing.
import 'fast-text-encoding'
// react-native-skia evaluates before react-native-webgpu.
//
// Both register a Worklets custom serializer when first imported, and Worklets
// tries them in registration order. Up to react-native-webgpu 0.13, WebGPU's
// predicate claimed anything with native state and a `Symbol.toStringTag` on
// its prototype — a shape Skia objects share — so Skia's had to run first.
// Since 0.14 the predicate checks the native state's type and rejects Skia
// objects; the order is kept as a safeguard.
import 'react-native-skia'
import { installWebGPU } from 'react-native-webgpu'
import { scheduleOnUI } from 'react-native-worklets'

/**
 * Importing react-native-webgpu installs `navigator.gpu`, the GPU flag
 * constants, and the WebGPU constructors (for `instanceof`) on the main JS
 * runtime only. Worklet runtimes start without them. The UI runtime runs Skia
 * and Reanimated worklets that can touch WebGPU values, so it gets them up
 * front.
 *
 * Any other worklet runtime that touches WebGPU or sends class instances back
 * across needs its own `installWebGPU()` call: the three.js runtime does it in
 * its initializer, and kit's scene worker (`useGpuScene`) in its own.
 */
scheduleOnUI(() => {
  'worklet'
  installWebGPU()
})
