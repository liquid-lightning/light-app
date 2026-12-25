import type { AssetId } from '@repo/wallet-core'
import { BottomSheet } from 'heroui-native'
import { type ComponentProps, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native'

import { useAssetTotal } from '@/app-screens/app/screens/Home/hooks/use-asset-total'
import type { TokenPlace } from '@/app-screens/app/screens/Home/tokens'

import { NetworkBar } from './NetworkBar'
import { NetworkSheet } from './NetworkSheet'
import { TotalSheet } from './TotalSheet'

// The bars scroll once they are taller than this share of the screen.
const MAX_LIST_SHARE = 0.6

type Props = {
  /** Every network the total is made of. */
  places: readonly TokenPlace[]
  onClosed: () => void
} & Pick<ComponentProps<typeof NetworkSheet>, 'token' | 'onTurnOnLightning'> &
  Pick<ComponentProps<typeof NetworkBar>, 'whole'>

/** Every network of the token as the unfolded total shows its largest ones. */
export function NetworksSheet({ token, places, whole, onTurnOnLightning, onClosed }: Props) {
  const { t } = useTranslation()
  const { total, unit } = useAssetTotal(token)
  const { height } = useWindowDimensions()
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [openedId, setOpenedId] = useState<AssetId | null>(null)
  const opened = places.find(({ assetId }) => assetId === openedId)

  return (
    <TotalSheet onClosed={onClosed} scrollableRef={scrollRef}>
      <View className='gap-3'>
        <BottomSheet.Title>
          {t('Networks · {{amount}}', { amount: `${total} ${unit}` })}
        </BottomSheet.Title>
        <ScrollView ref={scrollRef} style={{ maxHeight: height * MAX_LIST_SHARE, flexGrow: 0 }}>
          {places.map(place => (
            <NetworkBar
              key={place.assetId}
              token={token}
              place={place}
              whole={whole}
              onPress={() => setOpenedId(place.assetId)}
            />
          ))}
        </ScrollView>
        {opened && (
          <NetworkSheet
            token={token}
            place={opened}
            onTurnOnLightning={onTurnOnLightning}
            onClosed={() => setOpenedId(null)}
          />
        )}
      </View>
    </TotalSheet>
  )
}
