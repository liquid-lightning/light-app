import type { StyleProp, ViewStyle } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { Canvas } from 'react-native-webgpu'

import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import { boltLightScene } from './scene.worklet'

type Props = {
  style?: StyleProp<ViewStyle>
  /** False pauses drawing, such as while the light is covered. */
  active?: boolean
}

/**
 * The soft bolt of light behind Intro: a TypeGPU scene that fades in when Intro
 * opens (at once with Reduce Motion), drawn only while it fades.
 */
export function BoltLight({ style, active }: Props) {
  const reduceMotion = useReducedMotion()
  const { canvas } = useGpuScene(
    boltLightScene,
    { appearance: reduceMotion ? 'still' : 'fade' },
    // 2×: the light is soft, but the dither is per pixel and the core edge
    // stays crisp; drawing stops once the light is at rest, so the cost is
    // limited to the fade. Premultiplied: the screen's black shows
    // through where there is no light.
    { maxPixelRatio: 2, alphaMode: 'premultiplied', active },
  )

  return <Canvas {...canvas} pointerEvents='none' style={style} />
}
