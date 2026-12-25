import { PressableFeedback } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AssetIcon } from '@/common/AssetIcon'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  asset: Pick<LightningDisplayAsset, 'assetId' | 'symbol'>
  /** Opens the list of assets to pick another one; the label alone unless set. */
  onPress?: () => void
  isDisabled?: boolean
}

/** The asset an amount is in, on the amount's own line, where `AssetTrigger` is too large. */
export function AssetLabel({ asset, onPress, isDisabled = false }: Props) {
  const { t } = useTranslation()

  const label = (
    <>
      <AssetIcon assetId={asset.assetId} size={22} />
      <UiText variant='title-medium'>{asset.symbol}</UiText>
    </>
  )

  if (!onPress) return <View className='flex-row items-center gap-2'>{label}</View>

  return (
    <PressableFeedback
      onPress={onPress}
      isDisabled={isDisabled}
      hitSlop={8}
      accessibilityRole='button'
      accessibilityHint={t('Shows every asset')}
      className='flex-row items-center gap-2'
    >
      {label}
      <UiLucideIcon as={ChevronDownIcon} size={18} className='text-muted' />
    </PressableFeedback>
  )
}
