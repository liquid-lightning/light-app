import { createScene as createBoltLightScene } from './scene'

export const boltLightScene: typeof createBoltLightScene = (root, surface, options) => {
  'worklet'
  return createBoltLightScene(root, surface, options)
}
