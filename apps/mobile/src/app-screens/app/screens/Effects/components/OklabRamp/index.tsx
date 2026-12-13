import type { StyleProp, ViewStyle } from 'react-native'
import { Canvas } from 'react-native-webgpu'

import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import { oklabRampScene } from './scene.worklet'

type OklabRampProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

/** sRGB against Oklab interpolation, one above the other (see `scene.ts`). */
export function OklabRamp({ style, active }: OklabRampProps) {
  // Smooth ramps: nothing a 1× buffer loses.
  const { canvas } = useGpuScene(oklabRampScene, {}, { maxPixelRatio: 1, active })

  return <Canvas {...canvas} pointerEvents='none' style={style} />
}
