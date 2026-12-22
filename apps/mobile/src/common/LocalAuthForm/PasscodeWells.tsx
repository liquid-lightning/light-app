import { useTranslation } from 'react-i18next'
import type { ViewProps } from 'react-native'
import Animated, { css, useReducedMotion } from 'react-native-reanimated'

import { cn } from '@/theme/utils'
import { UiDeboss } from '@/ui/UiDeboss'

// Ink settles into a well, and lifts out of it on delete.
const INK_TRANSITION_MS = 160

// A wrong entry shakes the row once, sideways, as the system passcode does: six 50ms steps.
const SHAKE = css.keyframes({
  from: { transform: [{ translateX: 0 }] },
  '17%': { transform: [{ translateX: -8 }] },
  '33%': { transform: [{ translateX: 8 }] },
  '50%': { transform: [{ translateX: -6 }] },
  '67%': { transform: [{ translateX: 6 }] },
  '83%': { transform: [{ translateX: -3 }] },
  to: { transform: [{ translateX: 0 }] },
})
const SHAKE_MS = 300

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
  // CSS animations ignore the system setting, so it is read here. The callers clear the error
  // after the shake, so the next wrong entry starts it again.
  const isReducedMotion = useReducedMotion()

  return (
    <Animated.View
      {...rest}
      accessible
      accessibilityLabel={t('{{entered}} of {{total}} digits entered', { entered, total: length })}
      className={cn('flex-row gap-4', className)}
      style={{
        animationName: hasError && !isReducedMotion ? SHAKE : 'none',
        animationDuration: SHAKE_MS,
        animationTimingFunction: 'ease-in-out',
      }}
    >
      {Array.from({ length }, (_, index) => {
        const isFilled = index < entered

        return (
          <UiDeboss key={index} depth='medium' className='size-[26px] items-center justify-center'>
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
          </UiDeboss>
        )
      })}
    </Animated.View>
  )
}
