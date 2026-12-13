import { createScene as createFlowFieldScene } from './scene'

// Babel forwards this file's relative imports to the scene worker (see
// `relativePaths` in babel.config.js), so the worker loads `scene.ts` with its
// shaders instead of receiving copies of them. The import is renamed because
// Bundle Mode names a worklet's file after a hash of its code: wrappers that
// read the same, `createScene(root, surface)`, share one file and all run the
// last scene written to it.
export const flowFieldScene: typeof createFlowFieldScene = (root, surface) => {
  'worklet'
  return createFlowFieldScene(root, surface)
}
