import type { Stage } from '@typegpu/kit/native/react'

import { createScene as createDuoScene, type DuoPages, type DuoScene } from './scene'

// Babel forwards this file's relative imports to the scene worker (see
// `relativePaths` in babel.config.js), so the worker loads `scene.ts` with its
// shaders instead of receiving copies of them. The import is renamed so this
// worklet's code, and so its Bundle Mode file, differs from every other
// scene's (see `Effects/components/FlowField/scene.worklet.ts`).
export const duoScene: typeof createDuoScene = (root, surface, options) => {
  'worklet'
  return createDuoScene(root, surface, options)
}

/** Sent to the running scene whenever the snapshots texture or the page geometry change. */
export function setPages({ scene }: Stage<DuoScene>, pages: DuoPages) {
  'worklet'
  scene.setPages(pages)
}
