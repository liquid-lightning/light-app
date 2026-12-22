import { PressableFeedback, SkeletonGroup } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { AssetIcon } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetIcon'
import type { AssetsSlot } from '@/app-screens/app/screens/Home/screens/Overview/slots'
import { isListedAsset } from '@/common/chain-families'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// As tall as the avatar with room for a press.
const HEIGHT = 40

type Props = {
  /** The carousel's current slide. */
  slot: AssetsSlot | undefined
  /** Opens the list of every asset. */
  onPress: () => void
}

/**
 * The selected asset above its gauge: its icon, symbol and name, with a chevron; the whole row
 * opens the list of every asset. A network still syncing shows its place; a failed one, its name.
 */
export function AssetTrigger({ slot, onPress }: Props) {
  const { t } = useTranslation()

  const content = (() => {
    if (slot?.kind === 'holding') {
      const { holding } = slot
      const onchain = positionOf(holding, 'onchain')
      const name =
        onchain && !isListedAsset(onchain.asset)
          ? t('{{name}}, raw units', { name: holding.name })
          : holding.name

      return (
        <>
          <AssetIcon assetId={holding.assetId} size={28} />
          <UiText variant='title-medium' numberOfLines={1}>
            {holding.symbol}
          </UiText>
          <UiText variant='body-large' className='text-muted shrink' numberOfLines={1}>
            {name}
          </UiText>
        </>
      )
    }

    if (slot?.kind === 'error') {
      return (
        <UiText variant='title-medium' numberOfLines={1}>
          {slot.scopedChain.chain.name}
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
      <PressableFeedback
        onPress={onPress}
        accessibilityRole='button'
        accessibilityHint={t('Shows every asset')}
        className='max-w-full flex-row items-center gap-2 rounded-full px-2'
        style={{ height: HEIGHT }}
      >
        {content}
        <UiLucideIcon as={ChevronDownIcon} size={18} className='text-muted' />
      </PressableFeedback>
    </View>
  )
}
