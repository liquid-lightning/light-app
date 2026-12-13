import type { StyleProp, ViewStyle } from 'react-native'
import { Canvas } from 'react-native-webgpu'

import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import { sdfMetaballsScene } from './scene.worklet'

type SdfMetaballsProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

/** Liquid metaballs from signed distance fields (see `scene.ts`). */
export function SdfMetaballs({ style, active }: SdfMetaballsProps) {
  // Soft gradients and a smoothstep edge: 1.5× keeps the rim crisp enough.
  const { canvas } = useGpuScene(sdfMetaballsScene, {}, { maxPixelRatio: 1.5, active })

  return <Canvas {...canvas} pointerEvents='none' style={style} />
}
