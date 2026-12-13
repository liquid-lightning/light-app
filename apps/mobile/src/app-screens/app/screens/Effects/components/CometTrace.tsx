import { useMemo, useState } from 'react'
import { type LayoutChangeEvent, type StyleProp, View, type ViewStyle } from 'react-native'
import { type SharedValue, useDerivedValue } from 'react-native-reanimated'
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Path,
  RadialGradient,
  Rect,
  Skia,
  type SkPath,
  SweepGradient,
  vec,
} from 'react-native-skia'

import { useRenderClock } from '@/core/gpu/use-render-clock'
import { useRenderVisibility } from '@/core/gpu/use-render-visibility'

type CometTraceProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

type Size = { width: number; height: number }

/** Hypotrochoid radii: the fixed ring, the wheel rolling inside it, and the pen's offset. */
const RING = 5
const WHEEL = 3
const PEN = 5
/** The curve closes once the wheel's turns line up with the ring: 2π·WHEEL / gcd(RING, WHEEL). */
const PERIOD = 2 * Math.PI * WHEEL
const SAMPLES_PER_PERIOD = 900

const LAP_MS = 9000
/** Tail length as a fraction of one lap. */
const TRAIL = 0.2
const PALETTE = ['#22d3ee', '#a78bfa', '#f472b6', '#22d3ee']

/**
 * Tapered tail: each layer is the same trimmed stroke reaching a shorter way
 * back from the head, so the additive overlap brightens towards the comet.
 */
const TAIL_LAYERS = [
  { reach: 1, width: 1.5 },
  { reach: 0.55, width: 3 },
  { reach: 0.25, width: 5 },
] as const

/**
 * Traces the curve twice so the head can run over the second lap while its
 * tail reaches back into the first. Trimming a single lap would snap the tail
 * off every time the head crossed the seam.
 */
function buildOrbit({ width, height }: Size) {
  const scale = ((Math.min(width, height) / 2) * 0.82) / (RING - WHEEL + PEN)
  const ratio = (RING - WHEEL) / WHEEL
  const builder = Skia.PathBuilder.Make()

  for (let i = 0; i <= SAMPLES_PER_PERIOD * 2; i++) {
    const t = (i / SAMPLES_PER_PERIOD) * PERIOD
    const x = width / 2 + scale * ((RING - WHEEL) * Math.cos(t) + PEN * Math.cos(ratio * t))
    const y = height / 2 + scale * ((RING - WHEEL) * Math.sin(t) - PEN * Math.sin(ratio * t))

    if (i === 0) builder.moveTo(x, y)
    else builder.lineTo(x, y)
  }

  const path = builder.build()
  const contour = Skia.ContourMeasureIter(path, false, 1).next()

  return { path, contour }
}

/**
 * A comet tracing a spirograph curve, drawn with Skia and animated on the UI
 * thread.
 *
 * The orbit's `SkPath` and `SkContourMeasure` are built on the JS thread and
 * read from UI-thread worklets every frame, so both cross the runtime boundary
 * through Skia's Worklets serializer — which is why Skia's must be registered
 * ahead of WebGPU's (see `core/gpu/install.ts`).
 *
 * Its clock stops whenever the comet is out of sight. Skia's own `useClock`
 * cannot stop, which kept this canvas replaying on hidden tabs, behind the
 * detail screen, and in the background. The clock lives outside the
 * `<Canvas>`: Skia renders its children with its own reconciler, where
 * navigation hooks have no context.
 */
export function CometTrace({ style, active }: CometTraceProps) {
  const [size, setSize] = useState<Size | null>(null)
  const clock = useRenderClock(useRenderVisibility(active))

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setSize({ width: layout.width, height: layout.height })

  return (
    <View style={style} pointerEvents='none' onLayout={onLayout}>
      <Canvas style={{ flex: 1 }}>
        {size && size.width > 0 && size.height > 0 && <CometScene size={size} clock={clock} />}
      </Canvas>
    </View>
  )
}

function CometScene({ size, clock }: { size: Size; clock: SharedValue<number> }) {
  const { width, height } = size
  const center = vec(width / 2, height / 2)

  const { path, contour } = useMemo(() => buildOrbit({ width, height }), [width, height])

  // Trim positions are fractions of the doubled orbit; the head stays on the
  // second lap, in [0.5, 1).
  const head = useDerivedValue(() => 0.5 + ((clock.value % LAP_MS) / LAP_MS) * 0.5)
  const headPoint = useDerivedValue(() => {
    if (!contour) return { x: width / 2, y: height / 2 }
    const [position] = contour.getPosTan(head.value * contour.length())
    return { x: position.x, y: position.y }
  })
  const spin = useDerivedValue(() => [{ rotate: (clock.value / LAP_MS) * Math.PI * 2 }])

  return (
    <>
      <Rect x={0} y={0} width={width} height={height}>
        <RadialGradient
          c={center}
          r={Math.max(width, height) * 0.75}
          colors={['#1e1b4b', '#020617']}
        />
      </Rect>

      {/* The full orbit, faint, so the comet has a visible track. */}
      <Path path={path} style='stroke' strokeWidth={1} color='rgba(148, 163, 184, 0.16)' />

      <Group blendMode='plus'>
        <TailStroke
          path={path}
          head={head}
          reach={0.5}
          width={14}
          center={center}
          spin={spin}
          glow
        />
        {TAIL_LAYERS.map(layer => (
          <TailStroke
            key={layer.reach}
            path={path}
            head={head}
            reach={layer.reach}
            width={layer.width}
            center={center}
            spin={spin}
          />
        ))}

        <Circle c={headPoint} r={18} color='#a78bfa'>
          <BlurMask blur={14} style='normal' />
        </Circle>
        <Circle c={headPoint} r={4} color='#f8fafc' />
      </Group>
    </>
  )
}

type TailStrokeProps = {
  path: SkPath
  head: SharedValue<number>
  /** How far back from the head this stroke reaches, as a fraction of the tail. */
  reach: number
  width: number
  center: { x: number; y: number }
  spin: SharedValue<{ rotate: number }[]>
  glow?: boolean
}

function TailStroke({ path, head, reach, width, center, spin, glow }: TailStrokeProps) {
  // Halved because trim fractions span the doubled orbit, not one lap.
  const start = useDerivedValue(() => head.value - (reach * TRAIL) / 2)

  return (
    <Path
      path={path}
      start={start}
      end={head}
      style='stroke'
      strokeWidth={width}
      strokeCap='round'
      strokeJoin='round'
      opacity={glow ? 0.55 : 1}
    >
      <SweepGradient c={center} colors={PALETTE} origin={center} transform={spin} />
      {glow && <BlurMask blur={10} style='normal' />}
    </Path>
  )
}
