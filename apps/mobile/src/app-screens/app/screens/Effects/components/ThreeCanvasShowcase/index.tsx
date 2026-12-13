import { useMemo } from 'react'
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'
import {
  Path,
  RadialGradient,
  Rect,
  Canvas as SkiaCanvas,
  Skia,
  type SkSize,
  useCanvasSize,
  vec,
} from 'react-native-skia'
import { Canvas } from 'react-native-webgpu'

import { useThreeCanvas } from '@/core/three'

import { makeWaveScene } from './scene'

type ThreeCanvasShowcaseProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

const BRACKET = 18
const BRACKET_INSET = 14

/**
 * Mode A — three.js on its own WebGPU canvas, the default for any 3D.
 *
 * The scene renders on a device of its own and presents straight to the
 * canvas. The Skia overlay above it is a separate native layer that the OS
 * composites: it shares no texture with three, and with no animated values it
 * is drawn once and never again. Putting UI over 3D never needs the Skia
 * bridge.
 */
export function ThreeCanvasShowcase({ style, active }: ThreeCanvasShowcaseProps) {
  const { ref, onLayout } = useThreeCanvas(makeWaveScene, { active })
  const { size: overlaySize, onLayout: onOverlayLayout } = useCanvasSize()

  return (
    <View style={style} pointerEvents='none'>
      <Canvas ref={ref} onLayout={onLayout} style={StyleSheet.absoluteFill} />
      <SkiaCanvas onLayout={onOverlayLayout} style={StyleSheet.absoluteFill}>
        {overlaySize.width > 0 && <Overlay size={overlaySize} />}
      </SkiaCanvas>
    </View>
  )
}

/** A vignette and corner brackets: static, so Skia records it once. */
function Overlay({ size: { width, height } }: { size: SkSize }) {
  const brackets = useMemo(() => {
    const builder = Skia.PathBuilder.Make()
    const corners = [
      [BRACKET_INSET, BRACKET_INSET, 1, 1],
      [width - BRACKET_INSET, BRACKET_INSET, -1, 1],
      [BRACKET_INSET, height - BRACKET_INSET, 1, -1],
      [width - BRACKET_INSET, height - BRACKET_INSET, -1, -1],
    ] as const
    for (const [x, y, dx, dy] of corners) {
      builder.moveTo(x, y + BRACKET * dy)
      builder.lineTo(x, y)
      builder.lineTo(x + BRACKET * dx, y)
    }
    return builder.build()
  }, [width, height])

  return (
    <>
      <Rect x={0} y={0} width={width} height={height}>
        <RadialGradient
          c={vec(width / 2, height / 2)}
          r={Math.max(width, height) * 0.7}
          colors={['rgba(2, 6, 23, 0)', 'rgba(2, 6, 23, 0.85)']}
        />
      </Rect>
      <Path
        path={brackets}
        style='stroke'
        strokeWidth={2}
        strokeCap='round'
        color='rgba(226, 232, 240, 0.7)'
      />
    </>
  )
}
