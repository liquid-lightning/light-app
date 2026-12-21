import type { Stage } from '@typegpu/kit/native/react'

import { type BoltPressScene, type BoltPalette, createScene as createBoltPressScene } from './scene'

export const boltPressScene: typeof createBoltPressScene = (root, surface, options) => {
  'worklet'
  return createBoltPressScene(root, surface, options)
}

/** Sent when the app theme changes: the running scene switches paper and black card. */
export function setBoltPalette({ scene }: Stage<BoltPressScene>, palette: BoltPalette) {
  'worklet'
  scene.setPalette(palette)
}
