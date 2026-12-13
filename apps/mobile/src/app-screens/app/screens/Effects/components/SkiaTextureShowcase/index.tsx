import type { StyleProp, ViewStyle } from 'react-native'
import { Canvas } from 'react-native-webgpu'

import { useThreeCanvas } from '@/core/three'

import { makeDialCubeScene } from './scene'

type SkiaTextureShowcaseProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

/**
 * Mode C — a Skia drawing as a three.js texture.
 *
 * The scene still presents to a plain WebGPU canvas, but on Skia's device:
 * three can only sample a texture Skia draws if both live on the same one.
 */
export function SkiaTextureShowcase({ style, active }: SkiaTextureShowcaseProps) {
  const { ref, onLayout } = useThreeCanvas(makeDialCubeScene, { device: 'skia', active })

  return <Canvas ref={ref} onLayout={onLayout} pointerEvents='none' style={style} />
}
