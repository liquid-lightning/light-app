import { PressableFeedback } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import Animated, {
  type DerivedValue,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated'

import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { placeTotalOf, type Token, type TokenPlace } from '@/app-screens/app/screens/Home/tokens'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { GROOVE_HEIGHT } from './Groove'
import { NETWORK_BAR_HEIGHT, NETWORK_BAR_PADDING, NetworkBar } from './NetworkBar'
import { SplitGroove } from './SplitGroove'

// How many networks the total unfolds into; with more, the rest are one row. A single one more
// takes the row's place itself.
const SHOWN_COUNT = 3
const REST_HEIGHT = 36
const UNFOLD_MS = 260

type Props = {
  token: Token
  /** The networks the total is made of, in the order they show; more than one. */
  places: readonly TokenPlace[]
  /** What the longest bar stands for, in the token's base units. */
  whole: string
  isOpen: boolean
  /** The folded total is a groove of its own; none where the total alone says it all. */
  hasGroove: boolean
  onNetworkPress: (place: TokenPlace) => void
  onRestPress: () => void
}

/**
 * The total's groove that comes apart into one per network: each slides from where the total's
 * was down to its row, and back. The page under it follows its height.
 */
export function UnfoldingBars({
  token,
  places,
  whole,
  isOpen,
  hasGroove,
  onNetworkPress,
  onRestPress,
}: Props) {
  const { t } = useTranslation()
  const { format } = useFormatAmount()
  const shown = places.length > SHOWN_COUNT + 1 ? places.slice(0, SHOWN_COUNT) : places
  const rest = places.slice(shown.length)
  const restTotal = rest
    .reduce(
      (sum, place) => sum + (place.state === 'held' ? BigInt(placeTotalOf(token, place)) : 0n),
      0n,
    )
    .toString()
  const foldedHeight = hasGroove ? GROOVE_HEIGHT : 0
  const openHeight = shown.length * NETWORK_BAR_HEIGHT + (rest.length > 0 ? REST_HEIGHT : 0)

  const progress = useDerivedValue<number>(() =>
    withTiming(isOpen ? 1 : 0, { duration: UNFOLD_MS }),
  )
  const heightStyle = useAnimatedStyle(() => ({
    height: interpolate(progress.value, [0, 1], [foldedHeight, openHeight]),
  }))
  const foldedStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }))

  return (
    <Animated.View className='overflow-hidden' style={heightStyle}>
      {hasGroove && (
        <Animated.View className='absolute inset-x-0 top-0' style={foldedStyle}>
          <SplitGroove token={token} />
        </Animated.View>
      )}
      <View
        pointerEvents={isOpen ? 'auto' : 'none'}
        accessibilityElementsHidden={!isOpen}
        importantForAccessibility={isOpen ? 'auto' : 'no-hide-descendants'}
      >
        {shown.map((place, index) => (
          <Sliding key={place.assetId} progress={progress} index={index}>
            <NetworkBar
              token={token}
              place={place}
              whole={whole}
              onPress={() => onNetworkPress(place)}
            />
          </Sliding>
        ))}
        {rest.length > 0 && (
          <Sliding progress={progress} index={shown.length}>
            <PressableFeedback
              onPress={onRestPress}
              accessibilityRole='button'
              className='flex-row items-center gap-2'
              style={{ height: REST_HEIGHT }}
            >
              <UiText variant='title-small' className='text-muted flex-1'>
                {t('{{count}} more network', { count: rest.length })}
              </UiText>
              <UiText variant='title-small' className='text-muted tabular-nums'>
                {format(restTotal, token)}
              </UiText>
              <UiLucideIcon as={ChevronRightIcon} size={16} className='text-muted' />
            </PressableFeedback>
          </Sliding>
        )}
      </View>
    </Animated.View>
  )
}

/** A row that starts with its groove over the total's and slides to its own place. */
function Sliding({
  progress,
  index,
  children,
}: {
  progress: DerivedValue<number>
  index: number
  children: ReactNode
}) {
  const grooveTop = (index + 1) * NETWORK_BAR_HEIGHT - NETWORK_BAR_PADDING - GROOVE_HEIGHT
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: interpolate(progress.value, [0, 1], [-grooveTop, 0]) }],
  }))

  return <Animated.View style={style}>{children}</Animated.View>
}
