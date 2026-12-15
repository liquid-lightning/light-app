import type { PortfolioAsset } from '@repo/wallet-core'
import { Label, ListGroup, Select } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiAvatarInitial from '@/ui/UiAvatar/initial'

/** What picking an asset shows of it; wallet and Lightning assets alike. */
export type PickableAsset = Pick<PortfolioAsset, 'rawAssetId' | 'symbol' | 'name'>

type Props<Asset extends PickableAsset> = {
  /** Never empty; the first is shown when `value` names none of them. */
  assets: readonly Asset[]
  value: string
  onChange: (rawAssetId: string) => void
  isDisabled: boolean
  /** "Asset" unless the choice is named otherwise ("Receive as"). */
  label?: string
}

/** Which asset a move is in: a picker, or the only asset when there is nothing to pick from. */
export function AssetPicker<Asset extends PickableAsset>({
  assets,
  value,
  onChange,
  isDisabled,
  label,
}: Props<Asset>) {
  const { t } = useTranslation()
  const selected = assets.find(asset => asset.rawAssetId === value) ?? assets[0]
  const title = label ?? t('Asset')

  if (!selected) return null

  return (
    <View className='gap-2'>
      <Label>{title}</Label>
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
            <Select.Trigger accessibilityLabel={title}>
              <Select.Value placeholder={t('Select asset')} />
              <Select.TriggerIndicator />
            </Select.Trigger>
            <Select.Portal>
              <Select.Overlay />
              <Select.Content presentation='dialog'>
                <Select.ListLabel>{title}</Select.ListLabel>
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
