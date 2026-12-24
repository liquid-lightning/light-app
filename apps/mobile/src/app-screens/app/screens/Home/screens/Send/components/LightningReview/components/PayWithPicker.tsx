import { Description, Label, Radio, RadioGroup, Separator } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AssetIcon } from '@/common/AssetIcon'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiListGroupSection from '@/ui/UiListGroup/section'

/** The value of Automatic; every other value is an asset id. */
export const AUTOMATIC = 'automatic'

type Props = {
  /** `AUTOMATIC` or an asset's id. */
  value: string
  onChange: (value: string) => void
  /** What can pay the request, its own asset among them. */
  assets: readonly LightningDisplayAsset[]
  /** The asset the request is priced in; any other pays it through a swap. */
  requestAsset: LightningDisplayAsset
  /** Offers to let the service choose, as it does for an asset invoice. */
  hasAutomatic: boolean
  isDisabled: boolean
}

/** Which asset pays a Lightning request. */
export function PayWithPicker({
  value,
  onChange,
  assets,
  requestAsset,
  hasAutomatic,
  isDisabled,
}: Props) {
  const { t } = useTranslation()

  const options = [
    ...(hasAutomatic
      ? [
          {
            value: AUTOMATIC,
            icon: <UiDebossIcon icon={ZapIcon} tone='accent' isFilled />,
            label: t('Automatic'),
            description: t('Directly in {{symbol}}, or through a swap if you hold too little.', {
              symbol: requestAsset.symbol,
            }),
          },
        ]
      : []),
    ...assets.map(({ assetId, symbol }) => ({
      value: assetId,
      icon: <AssetIcon assetId={assetId} size={40} />,
      label: symbol,
      description: assetId === requestAsset.assetId ? undefined : t('Through the swap service'),
    })),
  ]

  return (
    <UiListGroupSection title={t('Pay with')}>
      <RadioGroup
        accessibilityLabel={t('Pay with')}
        value={value}
        isDisabled={isDisabled}
        onValueChange={onChange}
        className='gap-0'
      >
        {options.map((option, index) => (
          <Fragment key={option.value}>
            {index > 0 && <Separator />}
            <RadioGroup.Item value={option.value} className='p-4'>
              {option.icon}
              <View className='flex-1'>
                <Label>{option.label}</Label>
                {option.description !== undefined && (
                  <Description>{option.description}</Description>
                )}
              </View>
              <Radio />
            </RadioGroup.Item>
          </Fragment>
        ))}
      </RadioGroup>
    </UiListGroupSection>
  )
}
