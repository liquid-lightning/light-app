import { Skeleton } from 'heroui-native'
import { useState } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { StyleSheet, View } from 'react-native'

import { useRenderVisibility } from '@/core/gpu/use-render-visibility'

import { DuoCarousel } from './components/DuoCarousel'
import { PhotoPage } from './components/PhotoPage'
import { TripPage } from './components/TripPage'

type DuoTransitionShowcaseProps = {
  style?: StyleProp<ViewStyle>
  active?: boolean
}

type ShowcasePage = { kind: 'photo'; uri: string } | { kind: 'trip' }

/** Unsplash photos, cropped by its CDN to the page's 2:3, sharp at 2×. */
const photo = (id: string): ShowcasePage => ({
  kind: 'photo',
  uri: `https://images.unsplash.com/photo-${id}?w=800&h=1200&fit=crop&q=80`,
})

/** The page of controls is second: the first turn reaches it. */
const PAGES: ShowcasePage[] = [
  photo('1506905925346-21bda4d32df4'),
  { kind: 'trip' },
  photo('1501785888041-af3ef285b470'),
  photo('1470071459604-3b5ec3a7fe05'),
  photo('1441974231531-c6227db76b6e'),
  photo('1469474968028-56623f02e42e'),
  photo('1426604966848-d7adac402bff'),
  photo('1472214103451-9374bd1c798e'),
  photo('1447752875215-b2761acb3c5d'),
]

const PAGE_RADIUS = 28
const PAGE_STYLE = { height: '64%', aspectRatio: 2 / 3 } as const

/**
 * Stock photos, and one page of ordinary controls, turning like the leaves of
 * a book — the transition from the iPhone Duo launch: the page folds along
 * its middle, as the device does.
 */
export function DuoTransitionShowcase({ style, active }: DuoTransitionShowcaseProps) {
  // Autoplay only while someone can see it: scrolled into view, screen
  // focused, app in the foreground.
  const _visible = useRenderVisibility(active)
  // Until every page has its snapshot the carousel cannot turn, and photos
  // are still arriving: a skeleton in the page's place says so.
  const [ready, setReady] = useState(false)

  return (
    <View className='bg-background items-center justify-center' style={style}>
      <View style={PAGE_STYLE}>
        {/* Mounted while loading too: its pages must render to be snapshotted. */}
        <DuoCarousel
          data={PAGES}
          keyExtractor={page => (page.kind === 'photo' ? page.uri : 'trip')}
          renderItem={({ item, invalidate }) => {
            if (item.kind === 'trip') return <TripPage onChange={invalidate} />
            return <PhotoPage uri={item.uri} onDisplay={invalidate} />
          }}
          radius={PAGE_RADIUS}
          // autoplay={visible}
          autoplay={false}
          active={active}
          onReadyChange={setReady}
          style={StyleSheet.absoluteFill}
        />
        {!ready && <Skeleton style={[StyleSheet.absoluteFill, { borderRadius: PAGE_RADIUS }]} />}
      </View>
    </View>
  )
}
