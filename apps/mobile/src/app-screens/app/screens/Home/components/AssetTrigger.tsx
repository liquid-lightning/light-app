import type { Holding } from '@repo/wallet-core'
import { Chip, PressableFeedback, SkeletonGroup } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { AssetIcon } from '@/common/AssetIcon'
import { isListedAsset } from '@/common/chain-families'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { SharedAssetIcon } from './SharedAssetIcon'

const ICON_SIZE = 28
// As tall as the avatar with room for a press.
const HEIGHT = 40

type Props = {
  /** Undefined while its network still syncs, which shows its place. */
  holding: Holding | undefined
  /** None is picked yet: it asks for one instead of showing that it syncs. */
  isUnpicked?: boolean
  /** The holding's network, named in place of the asset where another one has the same coin. */
  network?: string
  /** Stands in for a holding that could not be read: its network's name. */
  failedName?: string
  /** How many tokens arrived that the list has not shown yet. */
  newCount?: number
  /** Opens the list of every asset; the asset alone unless set. */
  onPress?: () => void
  isDisabled?: boolean
  /** The icon moves to the asset's page and back. */
  isIconShared?: boolean
}

/**
 * The selected asset, centred: its icon, symbol and name, with a chevron; the whole row opens
 * the list of every asset.
 */
export function AssetTrigger({
  holding,
  isUnpicked = false,
  network,
  failedName,
  newCount = 0,
  onPress,
  isDisabled = false,
  isIconShared = false,
}: Props) {
  const { t } = useTranslation()

  const content = (() => {
    if (holding) {
      const onchain = positionOf(holding, 'onchain')
      const name = (() => {
        if (network !== undefined) return network
        if (onchain && !isListedAsset(onchain.asset)) {
          return t('{{name}}, raw units', { name: holding.name })
        }

        return holding.name
      })()

      return (
        <>
          {(() => {
            if (isIconShared) return <SharedAssetIcon assetId={holding.assetId} size={ICON_SIZE} />

            return <AssetIcon assetId={holding.assetId} size={ICON_SIZE} />
          })()}
          <UiText variant='title-medium' numberOfLines={1}>
            {holding.symbol}
          </UiText>
          <UiText variant='body-large' className='text-muted shrink' numberOfLines={1}>
            {name}
          </UiText>
        </>
      )
    }

    if (isUnpicked) return <UiText variant='title-medium'>{t('Choose an asset')}</UiText>

    if (failedName !== undefined) {
      return (
        <UiText variant='title-medium' numberOfLines={1}>
          {failedName}
        </UiText>
      )
    }

    return (
      <UiSkeleton label={t('Syncing…')} className='flex-row items-center gap-2'>
        <SkeletonGroup.Item className='size-7 rounded-lg' />
        <SkeletonGroup.Item className='h-4 w-32 rounded-md' />
      </UiSkeleton>
    )
  })()

  return (
    <View className='items-center'>
      {(() => {
        if (!onPress) {
          return (
            <View
              className='max-w-full flex-row items-center gap-2 px-2'
              style={{ height: HEIGHT }}
            >
              {content}
            </View>
          )
        }

        return (
          <PressableFeedback
            onPress={onPress}
            isDisabled={isDisabled}
            accessibilityRole='button'
            accessibilityHint={t('Shows every asset')}
            className='max-w-full flex-row items-center gap-2 rounded-full px-2'
            // On Android the icon moves inside the frames that clip it, and this one would hide it.
            style={{ height: HEIGHT, overflow: 'visible' }}
          >
            {content}
            {newCount > 0 && (
              <Chip size='sm' variant='secondary' color='default' className='self-center'>
                {t('{{total}} new', { total: newCount })}
              </Chip>
            )}
            <UiLucideIcon as={ChevronDownIcon} size={18} className='text-muted' />
          </PressableFeedback>
        )
      })()}
    </View>
  )
}
