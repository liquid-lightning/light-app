import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { View, type ViewProps } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useUniwind } from 'uniwind'

import { cn } from '@/theme/utils'

// Blind-debossed into the page and lit from the top-left (The Deboss Rule): the
// upper-left wall falls into shadow and the lower-right edge catches the light.
// The floor sits a shade off the surface, so the well stays a closed round press
// on the page and on a white sheet alike. On paper the shadow carries the well;
// on black card a soft lit edge and a faint sheen on the floor do.
const WELL = {
  paper: {
    floor: 'rgba(0, 0, 0, 0.035)',
    walls: 'inset 2px 3px 3px rgba(0, 0, 0, 0.26), inset -1px -1.5px 1px rgba(255, 255, 255, 0.95)',
  },
  card: {
    floor: 'rgba(255, 255, 255, 0.015)',
    walls: 'inset 2px 3px 3px rgba(0, 0, 0, 0.9), inset -1px -1.5px 3px rgba(255, 255, 255, 0.18)',
  },
}

// Ink settles into a well, and lifts out of it on delete.
const INK_TRANSITION_MS = 160

// A wrong entry shakes the row once, sideways, as the system passcode does.
const SHAKE_OFFSETS = [-8, 8, -6, 6, -3, 0]
const SHAKE_STEP_MS = 50

type Props = ViewProps & {
  /** The passcode's digit count. */
  length: number
  /** How many digits are entered. */
  entered: number
  /** A wrong entry: the ink turns red and the row shakes. */
  hasError?: boolean
}

/** A passcode entry's progress as wells pressed into the page, filled with ink per digit. */
export function PasscodeWells({ length, entered, hasError = false, className, ...rest }: Props) {
  const { t } = useTranslation()
  const { theme } = useUniwind()
  const well = theme === 'dark' ? WELL.card : WELL.paper
  const isReducedMotion = useReducedMotion()

  const shift = useSharedValue(0)
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }))

  useEffect(() => {
    if (!hasError || isReducedMotion) return

    shift.set(
      withSequence(...SHAKE_OFFSETS.map(offset => withTiming(offset, { duration: SHAKE_STEP_MS }))),
    )
  }, [hasError, isReducedMotion, shift])

  return (
    <Animated.View
      {...rest}
      accessible
      accessibilityLabel={t('{{entered}} of {{total}} digits entered', { entered, total: length })}
      className={cn('flex-row gap-4', className)}
      style={shakeStyle}
    >
      {Array.from({ length }, (_, index) => {
        const isFilled = index < entered

        return (
          <View
            key={index}
            className='size-[26px] items-center justify-center rounded-full'
            style={{ backgroundColor: well.floor }}
          >
            {/* Ink lies on the floor, so the walls' shadow and light fall over it. */}
            <Animated.View
              className={cn('size-5 rounded-full', hasError ? 'bg-danger' : 'bg-foreground')}
              style={{
                opacity: isFilled ? 1 : 0,
                transform: [{ scale: isFilled ? 1 : 0.6 }],
                transitionProperty: ['opacity', 'transform'],
                transitionDuration: INK_TRANSITION_MS,
                transitionTimingFunction: 'ease-out',
              }}
            />
            <View
              pointerEvents='none'
              className='absolute inset-0 rounded-full'
              style={{ boxShadow: well.walls }}
            />
          </View>
        )
      })}
    </Animated.View>
  )
}
