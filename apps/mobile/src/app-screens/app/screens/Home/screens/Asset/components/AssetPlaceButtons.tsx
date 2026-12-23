import type { Holding } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import { EyeIcon, EyeOffIcon, HouseIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import {
  defaultPlaceOf,
  useAssetPlaces,
} from '@/app-screens/app/screens/Home/hooks/use-asset-places'
import { assetChoicesStore } from '@/store/modules/asset-choices'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/**
 * Puts a token on Home or out of the asset list. A known one is always on Home, and one that is
 * there by itself can only be hidden.
 */
export function AssetPlaceButtons({ holding }: { holding: Holding }) {
  const { t } = useTranslation()
  const place = useAssetPlaces().placeOf(holding)
  const choose = assetChoicesStore.useStore(state => state.choose)

  if (trustOf(holding) === 'known') return null

  const isOnHome = place === 'home'
  const isHidden = place === 'hidden'

  return (
    <View className='flex-row gap-2'>
      {defaultPlaceOf(holding) === 'other' && (
        <Button
          variant='tertiary'
          className='flex-1'
          // Off Home it waits with the other tokens again.
          onPress={() => choose(holding.assetId, isOnHome ? null : 'home')}
        >
          <UiLucideIcon as={HouseIcon} size={18} className='text-foreground' />
          <Button.Label numberOfLines={1}>
            {isOnHome ? t('Remove from Home') : t('Show on Home')}
          </Button.Label>
        </Button>
      )}
      <Button
        variant='tertiary'
        className='flex-1'
        onPress={() => choose(holding.assetId, isHidden ? null : 'hidden')}
      >
        <UiLucideIcon as={isHidden ? EyeIcon : EyeOffIcon} size={18} className='text-foreground' />
        <Button.Label numberOfLines={1}>{isHidden ? t('Unhide') : t('Hide')}</Button.Label>
      </Button>
    </View>
  )
}
