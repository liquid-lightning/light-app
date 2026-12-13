import type { PortfolioAsset } from '@repo/wallet-core'
import { Label, ListGroup, Select } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiAvatarInitial from '@/ui/UiAvatar/initial'

type Props = {
  /** Native first, never empty. */
  assets: readonly [PortfolioAsset, ...PortfolioAsset[]]
  value: string
  onChange: (rawAssetId: string) => void
  isDisabled: boolean
}

/** The asset to send: a picker, or the only asset when there is nothing to pick from. */
export function AssetField({ assets, value, onChange, isDisabled }: Props) {
  const { t } = useTranslation()
  const selected = assets.find(asset => asset.rawAssetId === value) ?? assets[0]

  return (
    <View className='gap-2'>
      <Label>{t('Asset')}</Label>
      {(() => {
        if (assets.length === 1) {
          return (
            <ListGroup>
              <ListGroup.Item>
                <ListGroup.ItemPrefix>
                  <UiAvatarInitial size='sm' name={selected.symbol} />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={1}>{selected.symbol}</ListGroup.ItemTitle>
                  <ListGroup.ItemDescription numberOfLines={1}>
                    {selected.name}
                  </ListGroup.ItemDescription>
                </ListGroup.ItemContent>
              </ListGroup.Item>
            </ListGroup>
          )
        }

        return (
          <Select
            presentation='dialog'
            value={{ value: selected.rawAssetId, label: selected.symbol }}
            isDisabled={isDisabled}
            onValueChange={option => {
              if (option) onChange(option.value)
            }}
          >
            <Select.Trigger accessibilityLabel={t('Asset')}>
              <Select.Value placeholder={t('Select asset')} />
              <Select.TriggerIndicator />
            </Select.Trigger>
            <Select.Portal>
              <Select.Overlay />
              <Select.Content presentation='dialog'>
                <Select.ListLabel>{t('Asset')}</Select.ListLabel>
                {assets.map(asset => (
                  <Select.Item key={asset.rawAssetId} value={asset.rawAssetId} label={asset.symbol}>
                    <View className='flex-1 flex-row items-center gap-3'>
                      <UiAvatarInitial size='sm' name={asset.symbol} />
                      <View className='flex-1'>
                        <Select.ItemLabel />
                        <Select.ItemDescription numberOfLines={1}>
                          {asset.name}
                        </Select.ItemDescription>
                      </View>
                    </View>
                    <Select.ItemIndicator />
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Portal>
          </Select>
        )
      })()}
    </View>
  )
}
