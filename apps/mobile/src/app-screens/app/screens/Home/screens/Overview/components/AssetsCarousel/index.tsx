import { type Ref, useState } from 'react'
import { View } from 'react-native'
import { Carousel, type CarouselRef } from 'react-native-reanimated-carousel'

import type { AssetsSlot } from '@/app-screens/app/screens/Home/screens/Overview/slots'

import { gaugeHeightOf } from './components/AssetGauge'
import { AssetSlide, LEGEND_GAP, LEGEND_HEIGHT } from './components/AssetSlide'
import { ErrorSlide } from './components/ErrorSlide'
import { PlaceholderSlide } from './components/PlaceholderSlide'

// The gauge is as wide as the slide, up to this, so it keeps its proportion on a wide screen.
const MAX_GAUGE_WIDTH = 330
// A horizontal swipe takes over only past this, so the page still scrolls vertically.
const SWIPE_OFFSET_X = 10

type Props = {
  /** Moves the carousel to a slide, as the asset list does. */
  ref?: Ref<CarouselRef>
  /** Never empty. */
  slots: AssetsSlot[]
  /** The slide shown when the carousel mounts: the selected slot's. */
  selectedIndex: number
  /** Whether Lightning is on for a network, so slides keep a row for its legend: known before the holdings. */
  hasLightning: boolean
  onSelect: (index: number) => void
  onOpenDetails: () => void
  /** Each slide's inset from the carousel's edges, so a slide swipes out past it. */
  slideInset: { left: number; right: number }
}

/**
 * The account's assets, one slide each, with a network still syncing or failed to as one slide
 * in its place; the current slide is the selected one. Fills the width of its slot, which the
 * page places.
 */
export function AssetsCarousel({
  ref,
  slots,
  selectedIndex,
  hasLightning,
  onSelect,
  onOpenDetails,
  slideInset,
}: Props) {
  // The carousel pages by its own width, known once it is laid out.
  const [width, setWidth] = useState(0)
  const gaugeWidth = Math.min(MAX_GAUGE_WIDTH, width - slideInset.left - slideInset.right)
  // Before the layout, the height of a phone's gauge, so the page below does not jump.
  const height =
    gaugeHeightOf(width > 0 ? gaugeWidth : MAX_GAUGE_WIDTH) +
    (hasLightning ? LEGEND_GAP + LEGEND_HEIGHT : 0)

  return (
    <View style={{ height }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <Carousel
          ref={ref}
          style={{ width, height }}
          data={slots}
          defaultIndex={selectedIndex}
          keyExtractor={slot => slot.key}
          onSnapToItem={onSelect}
          onConfigurePanGesture={gesture => {
            gesture.activeOffsetX([-SWIPE_OFFSET_X, SWIPE_OFFSET_X])
          }}
          renderItem={({ item }) => (
            <View
              className='flex-1'
              style={{ paddingLeft: slideInset.left, paddingRight: slideInset.right }}
            >
              {(() => {
                if (item.kind === 'placeholder') return <PlaceholderSlide width={gaugeWidth} />
                if (item.kind === 'error') {
                  return <ErrorSlide chain={item.scopedChain.chain} width={gaugeWidth} />
                }

                return (
                  <AssetSlide
                    holding={item.holding}
                    scopedChain={item.scopedChain}
                    width={gaugeWidth}
                    hasLightning={hasLightning}
                    onPress={onOpenDetails}
                  />
                )
              })()}
            </View>
          )}
        />
      )}
    </View>
  )
}
