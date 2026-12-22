import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import Animated, { LinearTransition } from 'react-native-reanimated'

import { cn } from '@/theme/utils'

// At most this many dots show; past them the edge dots shrink to say more slides lie beyond.
const WINDOW = 5
const MOVE = LinearTransition.duration(200)

// The current dot is wide; an edge dot with slides beyond it, small.
const DOT = {
  current: { width: 18, height: 6 },
  edge: { width: 4, height: 4 },
  other: { width: 6, height: 6 },
}

type Props = {
  count: number
  /** The current slide. */
  index: number
}

/**
 * The assets carousel's page dots in a window of five around the current slide, which reads as a
 * wider dot; nothing for a single slide. Dozens of assets keep the same five dots.
 */
export function AssetsCarouselDots({ count, index }: Props) {
  const { t } = useTranslation()

  if (count < 2) return null

  const size = Math.min(count, WINDOW)
  // The window follows the current slide and stops at the ends.
  const first = Math.max(0, Math.min(index - Math.floor(WINDOW / 2), count - size))
  const dots = Array.from({ length: size }, (_, offset) => first + offset)

  return (
    <View
      accessibilityRole='text'
      accessibilityLabel={t('Asset {{index}} of {{total}}', { index: index + 1, total: count })}
      className='flex-row items-center gap-1.5'
    >
      {dots.map((dot, position) => {
        const isCurrent = dot === index
        const isEdge = (position === 0 && dot > 0) || (position === size - 1 && dot < count - 1)
        const kind = (() => {
          if (isCurrent) return 'current'
          if (isEdge) return 'edge'

          return 'other'
        })()

        return (
          <Animated.View
            key={dot}
            layout={MOVE}
            className={cn('rounded-full', isCurrent ? 'bg-foreground' : 'bg-muted/40')}
            style={DOT[kind]}
          />
        )
      })}
    </View>
  )
}
