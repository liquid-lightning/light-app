import type { StyleProp, ViewStyle } from 'react-native'
import { Canvas } from 'react-native-webgpu'

import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import { flowFieldScene } from './scene.worklet'

type FlowFieldProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

/**
 * Perlin streamlines (see `scene.ts`).
 *
 * Twelve noise samples per pixel: at 1× it holds 120 fps full screen, at 3×
 * it saturated the GPU. Soft streamlines lose nothing at 1×.
 */
export function FlowField({ style, active }: FlowFieldProps) {
  const { canvas } = useGpuScene(flowFieldScene, {}, { maxPixelRatio: 1, active })

  return <Canvas {...canvas} pointerEvents='none' style={style} />
}
