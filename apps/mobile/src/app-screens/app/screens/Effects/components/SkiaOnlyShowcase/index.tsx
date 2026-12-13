import { type StyleProp, View, type ViewStyle } from 'react-native'
import { type SharedValue, useDerivedValue } from 'react-native-reanimated'
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  RadialGradient,
  Rect,
  type SkSize,
  useCanvasSize,
  vec,
} from 'react-native-skia'

import { useRenderClock } from '@/core/gpu/use-render-clock'
import { useRenderVisibility } from '@/core/gpu/use-render-visibility'

type SkiaOnlyShowcaseProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

type Ring = {
  /** Radius as a share of the smaller canvas side. */
  radius: number
  dots: number
  /** Milliseconds per revolution; negative turns the other way. */
  period: number
  color: string
}

const RINGS: readonly Ring[] = [
  { radius: 0.14, dots: 6, period: 4000, color: '#f472b6' },
  { radius: 0.26, dots: 12, period: -7000, color: '#a78bfa' },
  { radius: 0.38, dots: 18, period: 11000, color: '#22d3ee' },
]

/**
 * Mode D — Skia alone: the 2D renderer, with no WebGPU code at all.
 *
 * Retained mode: the scene is recorded once, on the JS thread, and each frame
 * only writes three rotation values into that recording — no React render, no
 * drawing on the UI thread. The clock stops whenever the screen is not
 * visible, which Skia's own `useClock` cannot do, so the canvas stops
 * replaying too.
 */
export function SkiaOnlyShowcase({ style, active }: SkiaOnlyShowcaseProps) {
  const { size, onLayout } = useCanvasSize()
  const clock = useRenderClock(useRenderVisibility(active))

  return (
    <View style={style} pointerEvents='none'>
      <Canvas onLayout={onLayout} style={{ flex: 1 }}>
        {size.width > 0 && size.height > 0 && <Orbits size={size} clock={clock} />}
      </Canvas>
    </View>
  )
}

function Orbits({ size, clock }: { size: SkSize; clock: SharedValue<number> }) {
  const { width, height } = size
  const center = vec(width / 2, height / 2)
  const extent = Math.min(width, height)

  return (
    <>
      <Rect x={0} y={0} width={width} height={height}>
        <RadialGradient
          c={center}
          r={Math.max(width, height) * 0.7}
          colors={['#1e1b4b', '#020617']}
        />
      </Rect>
      <Group blendMode='plus'>
        {RINGS.map(ring => (
          <OrbitRing key={ring.period} ring={ring} center={center} extent={extent} clock={clock} />
        ))}
      </Group>
    </>
  )
}

type OrbitRingProps = {
  ring: Ring
  center: { x: number; y: number }
  extent: number
  clock: SharedValue<number>
}

function OrbitRing({ ring, center, extent, clock }: OrbitRingProps) {
  const radius = ring.radius * extent
  // The only per-frame value: one transform for the whole ring.
  const transform = useDerivedValue(() => [{ rotate: (clock.value / ring.period) * Math.PI * 2 }])

  const dots = Array.from({ length: ring.dots }, (_, index) => {
    const angle = (index / ring.dots) * Math.PI * 2
    return vec(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius)
  })

  return (
    <Group transform={transform} origin={center}>
      <Circle
        c={center}
        r={radius}
        style='stroke'
        strokeWidth={1}
        color={ring.color}
        opacity={0.25}
      />
      {dots.map(dot => (
        <Group key={`${dot.x},${dot.y}`}>
          <Circle c={dot} r={extent * 0.02} color={ring.color}>
            <BlurMask blur={8} style='normal' />
          </Circle>
          <Circle c={dot} r={extent * 0.007} color='#f8fafc' />
        </Group>
      ))}
    </Group>
  )
}
