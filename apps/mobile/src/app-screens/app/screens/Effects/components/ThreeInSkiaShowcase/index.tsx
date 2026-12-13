import type { StyleProp, ViewStyle } from 'react-native'
import { SkiaGraphiteView } from 'react-native-skia'

import { useThreeSkiaView } from '@/core/three'

import { makeKnotScene } from './scene'

type ThreeInSkiaShowcaseProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

/**
 * Mode B — three.js inside Skia: a 3D frame that Skia draws, then processes.
 *
 * The frosted band blurs the three.js frame behind it, which needs Skia to
 * read three's pixels — the one reason to pay for this path over a plain
 * WebGPU canvas.
 */
export function ThreeInSkiaShowcase({ style, active }: ThreeInSkiaShowcaseProps) {
  const { ref, onLayout } = useThreeSkiaView(makeKnotScene, { active })

  return (
    <SkiaGraphiteView
      ref={ref}
      onLayout={onLayout}
      android={{ opaque: true }}
      pointerEvents='none'
      style={style}
    />
  )
}
