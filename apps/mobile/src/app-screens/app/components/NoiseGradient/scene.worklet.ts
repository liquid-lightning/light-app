import type { Stage } from '@typegpu/kit/native/react'

import {
  createScene as createNoiseGradientScene,
  type Gradient,
  type NoiseGradientScene,
} from './scene'

// Babel forwards this file's relative imports to the scene worker (see
// `relativePaths` in babel.config.js), so the worker loads `scene.ts` with its
// shaders instead of receiving copies of them. The import is renamed so this
// worklet's code, and so its Bundle Mode file, differs from every other
// scene's (see `Effects/components/FlowField/scene.worklet.ts`).
export const noiseGradientScene: typeof createNoiseGradientScene = (root, surface, initial) => {
  'worklet'
  return createNoiseGradientScene(root, surface, initial)
}

/** Sent to the running scene when the gradient props change. */
export function setGradient({ scene }: Stage<NoiseGradientScene>, gradient: Gradient) {
  'worklet'
  scene.setGradient(gradient)
}
