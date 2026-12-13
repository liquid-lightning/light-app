import { type ReactElement, useState } from 'react'
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import { Easing, useAnimatedReaction, useSharedValue } from 'react-native-reanimated'
import {
  Carousel,
  type CarouselAnimation,
  type CarouselItemAnimation,
} from 'react-native-reanimated-carousel'
import { createSynchronizable } from 'react-native-worklets'

import { DuoSurface } from './components/DuoSurface'
import { usePageSnapshots } from './hooks/use-page-snapshots'

export type DuoCarouselRenderItemInfo<Item> = {
  item: Item
  index: number
  /**
   * Turns are drawn from snapshots of the pages. Call this when the page's
   * look changes after it first rendered — an image finished loading, data
   * arrived — so the next turn shows it as it is now.
   */
  invalidate: () => void
}

type DuoCarouselProps<Item> = {
  data: Item[]
  /** A page; it fills the carousel and is clipped to its rounded corners. */
  renderItem: (info: DuoCarouselRenderItemInfo<Item>) => ReactElement
  keyExtractor?: (item: Item, index: number) => string
  autoplay?: boolean
  /** Rest between two turns, in milliseconds. */
  autoplayInterval?: number
  radius?: number
  /** False while the carousel cannot be seen, so its surface stops drawing. */
  active?: boolean
  /**
   * Called as every page gets its snapshot (true) or a new surface starts
   * without them (false). The carousel cannot turn until it is ready.
   */
  onReadyChange?: (ready: boolean) => void
  /** Sizes and places the carousel; pages fill it. */
  style?: StyleProp<ViewStyle>
}

type Size = { width: number; height: number }

// Measured on the reference: the leaf lifts slowly, crosses upright about
// 45% of the way in, and spends the longer tail settling flat.
const TURN: CarouselAnimation = {
  type: 'timing',
  duration: 1100,
  easing: Easing.bezier(0.45, 0, 0.2, 1),
}

/** How far from a whole page the progress may be and still count as resting. */
const RESTING_EPSILON = 0.001

/**
 * Only the resting page is shown, on top; during a turn none is, and the
 * surface underneath draws the turn from snapshots. Hidden pages stay mounted
 * and laid out, so they can still be captured.
 *
 * The other pages must be hidden, not merely covered: the resting page's
 * antialiased rounded corners are partly transparent, and every page stacked
 * beneath would show through them as a light fringe.
 */
const showRestingPage: CarouselItemAnimation = relativeProgress => {
  'worklet'
  return {
    zIndex: Math.round((1 - Math.min(Math.abs(relativeProgress), 1)) * 100),
    opacity: Math.abs(relativeProgress) < RESTING_EPSILON ? 1 : 0,
  }
}

/**
 * A carousel that turns its pages like the leaves of a book bound down the
 * middle, the transition from the iPhone Duo launch: swipe or autoplay, and
 * the right half of the page lifts as frosted glass and turns over onto the
 * left, revealing the next page underneath.
 *
 * Pages are any views. At rest they are live; a turn is drawn on the GPU from
 * a snapshot of every page, retaken when a page calls `invalidate`.
 */
export function DuoCarousel<Item>({
  data,
  renderItem,
  keyExtractor,
  autoplay = false,
  autoplayInterval = 2200,
  radius = 28,
  active,
  onReadyChange,
  style,
}: DuoCarouselProps<Item>) {
  const [size, setSize] = useState<Size | null>(null)
  const { ready, invalidate, registerPage, layoutPage, attachSurface } = usePageSnapshots(
    data.length,
    onReadyChange,
  )

  const progress = useSharedValue(0)
  // The surface draws on its own runtime, where the shared value cannot be
  // read; mirror it into a value that can.
  const [progressSync] = useState(() => createSynchronizable(0))
  useAnimatedReaction(
    () => progress.value,
    value => progressSync.setBlocking(value),
  )
  const handleLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    setSize(previous =>
      previous?.width === layout.width && previous.height === layout.height
        ? previous
        : { width: layout.width, height: layout.height },
    )
  }

  return (
    <View style={style} onLayout={handleLayout}>
      {size && (
        <>
          <DuoSurface
            ref={attachSurface}
            pageSize={size}
            pageCount={data.length}
            radius={radius}
            progress={progressSync}
            active={active}
          />
          <Carousel
            data={data}
            keyExtractor={keyExtractor}
            loop
            // Held until every page has a snapshot, so no turn draws a
            // missing page.
            autoplay={autoplay && ready}
            scrollEnabled={ready}
            autoplayInterval={autoplayInterval}
            animation={TURN}
            itemAnimation={showRestingPage}
            progress={progress}
            style={size}
            renderItem={({ item, index }) => (
              <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
                {/* The snapshot target: unclipped, the surface rounds the corners itself. */}
                <View
                  ref={registerPage(index)}
                  onLayout={layoutPage(index)}
                  collapsable={false}
                  style={StyleSheet.absoluteFill}
                >
                  {renderItem({ item, index, invalidate: () => invalidate(index) })}
                </View>
              </View>
            )}
          />
        </>
      )}
    </View>
  )
}
