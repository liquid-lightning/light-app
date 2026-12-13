import { useEffect, useMemo } from 'react'
import { PixelRatio, type StyleProp, type ViewStyle } from 'react-native'
import { Canvas } from 'react-native-webgpu'

import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import type { Gradient } from './scene'
import { noiseGradientScene, setGradient } from './scene.worklet'

type NoiseGradientProps = {
  /** Gradient endpoints as `#rrggbb`. */
  from: string
  to: string
  /** Grain amount. 0 is a clean ramp, 0.06 is a subtle tooth, 0.15 is coarse. */
  grain?: number
  style?: StyleProp<ViewStyle>
  active?: boolean
}

function hexToRgb(hex: string): Gradient['start'] {
  const value = Number.parseInt(hex.replace('#', '').slice(0, 6), 16)

  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255]
}

/** A diagonal ramp with static per-pixel grain (see `scene.ts`). */
export function NoiseGradient({ from, to, grain = 0.06, style, active }: NoiseGradientProps) {
  const gradient = useMemo<Gradient>(
    () => ({ start: hexToRgb(from), end: hexToRgb(to), grain }),
    [from, to, grain],
  )

  // Drawn only when something changes, so the full ratio costs one frame, and
  // grain is per pixel.
  const { canvas, scene } = useGpuScene(noiseGradientScene, gradient, {
    maxPixelRatio: PixelRatio.get(),
    active,
  })

  // Kit types `send` as a method, but it is a closure that does not use `this`;
  // its docs prescribe exactly this destructuring.
  // oxlint-disable-next-line typescript/unbound-method
  const send = scene?.send
  useEffect(() => {
    send?.(setGradient, gradient)
  }, [send, gradient])

  return <Canvas {...canvas} pointerEvents='none' style={style} />
}
