import { useEffect, useMemo } from 'react'
import { processColor, type StyleProp, StyleSheet, type ViewStyle } from 'react-native'
import Animated, { Easing, FadeIn } from 'react-native-reanimated'
import { Canvas } from 'react-native-webgpu'
import { useCSSVariable, useUniwind } from 'uniwind'

import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import type { BoltPalette } from './scene'
import { boltPressScene, setBoltPalette } from './scene.worklet'

type Props = {
  style?: StyleProp<ViewStyle>
  /** False pauses drawing, such as while the bolt is covered. */
  active?: boolean
}

// The press appears once when Intro opens; Reanimated skips it under Reduce Motion.
const APPEAR = FadeIn.duration(2300).easing(Easing.out(Easing.exp))

/** A resolved color token as sRGB, 0–1. */
function toRgb(color: string | number | undefined): [number, number, number] {
  const argb = Number(processColor(String(color))) >>> 0
  return [((argb >>> 16) & 255) / 255, ((argb >>> 8) & 255) / 255, (argb & 255) / 255]
}

/**
 * The bolt behind Intro, blind-debossed into the page with a Current Blue to
 * Spark foil in its lower stem: a TypeGPU scene drawn once (the fade is the
 * view's opacity), redrawn when the app theme changes between paper and black
 * card.
 */
export function BoltPress({ style, active }: Props) {
  const { theme } = useUniwind()
  const accent = useCSSVariable('--accent')
  const spark = useCSSVariable('--spark')
  const palette = useMemo<BoltPalette>(
    () => ({ dark: theme === 'dark', accent: toRgb(accent), spark: toRgb(spark) }),
    [theme, accent, spark],
  )

  const { canvas, scene } = useGpuScene(
    boltPressScene,
    { palette },
    // 2×: the press is a fine edge and the dither is per pixel; the scene draws
    // once, so the cost is one frame. Premultiplied: the page's background
    // shows through, and the press is black and white layers over it.
    { maxPixelRatio: 2, alphaMode: 'premultiplied', active },
  )

  // The scene reads `options` once; a later theme change reaches it here.
  useEffect(() => {
    scene?.send(setBoltPalette, palette)
  }, [scene, palette])

  return (
    <Animated.View entering={APPEAR} pointerEvents='none' style={style}>
      <Canvas {...canvas} style={StyleSheet.absoluteFill} />
    </Animated.View>
  )
}
