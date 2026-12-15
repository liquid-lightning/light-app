import { Card, SkeletonGroup } from 'heroui-native'
import { useWindowDimensions, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { Carousel } from 'react-native-reanimated-carousel'

import type { HomeAsset } from '@/app-screens/app/screens/Home/hooks/use-home-assets'
import { useAppPaddings } from '@/theme/utils'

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
}

/** A slide still loading, shaped like an `AssetSlide` without a Lightning part. */
export function AssetsCarouselSkeleton({ accessibilityLabel }: { accessibilityLabel: string }) {
  return (
    <SkeletonGroup accessibilityLabel={accessibilityLabel}>
      <Card style={{ height: SLIDE_HEIGHT }}>
        <Card.Header className='flex-row items-center gap-3'>
          <SkeletonGroup.Item className='size-8 rounded-full' />
          <View className='flex-1 gap-1.5'>
            <SkeletonGroup.Item className='h-4 w-16 rounded-md' />
            <SkeletonGroup.Item className='h-3 w-28 rounded-md' />
          </View>
        </Card.Header>
        <Card.Body className='pt-3'>
          <SkeletonGroup.Item className='h-8 w-2/3 rounded-md' />
        </Card.Body>
      </Card>
    </SkeletonGroup>
  )
}

/** The account's assets, one slide each; the current slide is the selected asset. */
export function AssetsCarousel({
  assets,
  selectedIndex,
  progress,
  onSelect,
  onOpenDetails,
}: Props) {
  const { width } = useWindowDimensions()
  const appPaddings = useAppPaddings()
  const hasLightning = assets.some(asset => asset.lightning !== null)

  return (
    <Carousel
      // Edge to edge, so a slide swipes out of the page's padding.
      style={{
        width,
        height: hasLightning ? SLIDE_WITH_LIGHTNING_HEIGHT : SLIDE_HEIGHT,
        marginLeft: -appPaddings.left,
      }}
      data={assets}
      defaultIndex={selectedIndex}
      keyExtractor={asset => asset.rawAssetId}
      progress={progress}
      onSnapToItem={onSelect}
      onConfigurePanGesture={gesture => {
        gesture.activeOffsetX([-SWIPE_OFFSET_X, SWIPE_OFFSET_X])
      }}
      renderItem={({ item }) => (
        <View
          className='flex-1'
          style={{ paddingLeft: appPaddings.left, paddingRight: appPaddings.right }}
        >
          <AssetSlide asset={item} onPress={onOpenDetails} />
        </View>
      )}
    />
  )
}
