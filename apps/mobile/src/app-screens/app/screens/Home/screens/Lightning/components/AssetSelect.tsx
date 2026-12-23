import type { AssetId } from '@repo/wallet-core'
import { Select } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AssetIcon } from '@/app-screens/app/screens/Home/components/AssetIcon'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/** The asset a move is in, in one line. */
export function AssetLabel({ asset }: { asset: LightningDisplayAsset }) {
  return (
    <View className='flex-row items-center gap-2'>
      <AssetIcon assetId={asset.assetId} size={22} />
      <UiText variant='title-medium'>{asset.symbol}</UiText>
    </View>
  )
}

type Props = {
  /** Never empty. */
  assets: readonly LightningDisplayAsset[]
  value: LightningDisplayAsset
  onChange: (assetId: AssetId) => void
  isDisabled: boolean
}

/** The asset a move is in, on the amount's line: a press picks another one, when there is one. */
export function AssetSelect({ assets, value, onChange, isDisabled }: Props) {
  const { t } = useTranslation()

  if (assets.length === 1) return <AssetLabel asset={value} />

  return (
    <Select
      presentation='dialog'
      value={{ value: value.assetId, label: value.symbol }}
      isDisabled={isDisabled}
      onValueChange={option => {
        if (option) onChange(option.value)
      }}
    >
      <Select.Trigger
        variant='unstyled'
        hitSlop={8}
        accessibilityLabel={t('Asset')}
        accessibilityValue={{ text: value.symbol }}
        className='flex-row items-center gap-1.5'
      >
        <AssetLabel asset={value} />
        <UiLucideIcon as={ChevronDownIcon} size={16} className='text-muted' />
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation='dialog'>
          <Select.ListLabel>{t('Asset')}</Select.ListLabel>
          {assets.map(asset => (
            <Select.Item key={asset.assetId} value={asset.assetId} label={asset.symbol}>
              <View className='flex-1 flex-row items-center gap-3'>
                <AssetIcon assetId={asset.assetId} size={32} />
                <View className='flex-1'>
                  <Select.ItemLabel />
                  <Select.ItemDescription numberOfLines={1}>{asset.name}</Select.ItemDescription>
                </View>
              </View>
              <Select.ItemIndicator />
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  )
}
