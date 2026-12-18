import { useState } from 'react'
import { View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { Carousel } from 'react-native-reanimated-carousel'

import type { AssetsSlot } from '@/app-screens/app/screens/Home/screens/Overview/slots'

import { AssetSlide } from './components/AssetSlide'
import { ErrorSlide } from './components/ErrorSlide'
import { PlaceholderSlide } from './components/PlaceholderSlide'

// A slide's height: the token card, and once Lightning is on for a network, its Lightning chip's
// row (`h-6` after the body's `gap-3`) whether or not the slide has one.
const SLIDE_HEIGHT = 140
const SLIDE_WITH_LIGHTNING_HEIGHT = 176
// A horizontal swipe takes over only past this, so the page still scrolls vertically.
const SWIPE_OFFSET_X = 10

type Props = {
  /** Never empty. */
  slots: AssetsSlot[]
  /** The slide shown when the carousel mounts: the selected slot's. */
  selectedIndex: number
  /** Whether Lightning is on for a network, so slides keep a row for its chip: known before the holdings. */
  hasLightning: boolean
  /** Where the carousel is, written as it moves; what its page dots read. */
  progress: SharedValue<number>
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
  slots,
  selectedIndex,
  hasLightning,
  progress,
  onSelect,
  onOpenDetails,
  slideInset,
}: Props) {
  // The carousel pages by its own width, known once it is laid out.
  const [width, setWidth] = useState(0)
  const height = hasLightning ? SLIDE_WITH_LIGHTNING_HEIGHT : SLIDE_HEIGHT

  return (
    <View style={{ height }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <Carousel
          style={{ width, height }}
          data={slots}
          defaultIndex={selectedIndex}
          keyExtractor={slot => slot.key}
          progress={progress}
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
                if (item.kind === 'placeholder') {
                  return <PlaceholderSlide hasLightning={hasLightning} />
                }
                if (item.kind === 'error') return <ErrorSlide chain={item.scopedChain.chain} />

                return (
                  <AssetSlide
                    holding={item.holding}
                    scopedChain={item.scopedChain}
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
