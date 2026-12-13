import { createScene as createSdfMetaballsScene } from './scene'

// Babel forwards this file's relative imports to the scene worker (see
// `relativePaths` in babel.config.js), so the worker loads `scene.ts` with its
// shaders instead of receiving copies of them. The import is renamed so this
// worklet's code, and so its Bundle Mode file, differs from every other
// scene's (see `FlowField/scene.worklet.ts`).
export const sdfMetaballsScene: typeof createSdfMetaballsScene = (root, surface) => {
  'worklet'
  return createSdfMetaballsScene(root, surface)
}
