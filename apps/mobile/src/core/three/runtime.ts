import { createWorkletRuntime, type WorkletRuntime } from 'react-native-worklets'

import { installVsyncAnimationFrame } from '@/core/gpu/frame-driver'

import { installThreeEnvironment } from './environment'

let threeRuntime: WorkletRuntime | undefined

/**
 * The worklet runtime every three.js scene renders on: a thread of its own,
 * off the JS thread (React renders, navigation, garbage collection pauses) and
 * off the UI thread, which on iOS is the main thread — the one that also runs
 * UIKit, gestures, Reanimated, and every Skia view's present.
 *
 * Created on first use and kept for the life of the app. Its initializer
 * makes three.js loadable there and replaces the runtime's timer-based
 * `requestAnimationFrame` with a display-driven one.
 *
 * Bundle Mode with `three` in `importForwarding` (babel.config.js) is what lets
 * three.js modules evaluate on this runtime at all.
 */
export function getThreeRuntime(): WorkletRuntime {
  threeRuntime ??= createWorkletRuntime({
    name: 'three',
    initializer: () => {
      'worklet'
      installThreeEnvironment()
      installVsyncAnimationFrame()
    },
  })
  return threeRuntime
}
