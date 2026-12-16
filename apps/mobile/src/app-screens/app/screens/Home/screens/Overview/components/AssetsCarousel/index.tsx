import { Card, SkeletonGroup } from 'heroui-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { Carousel } from 'react-native-reanimated-carousel'

import type { HomeAsset } from '@/app-screens/app/screens/Home/hooks/use-home-assets'

import { AssetSlide } from './components/AssetSlide'

// A slide's height: the token card, and once an asset has a Lightning part, where its money is.
const SLIDE_HEIGHT = 140
const SLIDE_WITH_LIGHTNING_HEIGHT = 236
// A horizontal swipe takes over only past this, so the page still scrolls vertically.
const SWIPE_OFFSET_X = 10

type Props = {
  /** Never empty. */
  assets: HomeAsset[]
  /** The slide shown when the carousel mounts: the selected asset's. */
  selectedIndex: number
  /** Where the carousel is, written as it moves; what its page dots read. */
  progress: SharedValue<number>
  onSelect: (index: number) => void
  onOpenDetails: () => void
  /** Each slide's inset from the carousel's edges, so a slide swipes out past it. */
  slideInset: { left: number; right: number }
}

type SkeletonProps = {
  /** Whether the slides will have their Lightning part: the account has Lightning on. */
  hasLightning: boolean
}

/** A slide still loading, as tall as the slides it stands in for. Inside a `SkeletonGroup`. */
export function AssetsCarouselSkeleton({ hasLightning }: SkeletonProps) {
  return (
    <Card style={{ height: hasLightning ? SLIDE_WITH_LIGHTNING_HEIGHT : SLIDE_HEIGHT }}>
      <Card.Header className='flex-row items-center gap-3'>
        <SkeletonGroup.Item className='size-8 rounded-full' />
        <View className='flex-1 gap-1.5'>
          <SkeletonGroup.Item className='h-4 w-16 rounded-md' />
          <SkeletonGroup.Item className='h-3 w-28 rounded-md' />
        </View>
      </Card.Header>
      <Card.Body className='gap-3 pt-3'>
        <SkeletonGroup.Item className='h-8 w-2/3 rounded-md' />
        {hasLightning && (
          <View className='gap-1'>
            <SkeletonGroup.Item className='h-4 rounded-md' />
            <SkeletonGroup.Item className='h-4 rounded-md' />
            <SkeletonGroup.Item className='h-4 w-2/3 rounded-md' />
          </View>
        )}
      </Card.Body>
    </Card>
  )
}

/**
 * The account's assets, one slide each; the current slide is the selected
 * asset. Fills the width of its slot, which the page places.
 */
export function AssetsCarousel({
  assets,
  selectedIndex,
  progress,
  onSelect,
  onOpenDetails,
  slideInset,
}: Props) {
  // The carousel pages by its own width, known once it is laid out.
  const [width, setWidth] = useState(0)
  const hasLightning = assets.some(asset => asset.lightning !== null)
  const height = hasLightning ? SLIDE_WITH_LIGHTNING_HEIGHT : SLIDE_HEIGHT

  return (
    <View style={{ height }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <Carousel
          style={{ width, height }}
          data={assets}
          defaultIndex={selectedIndex}
          keyExtractor={asset => asset.assetId}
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
              <AssetSlide asset={item} onPress={onOpenDetails} />
            </View>
          )}
        />
      )}
    </View>
  )
}
