import type { NodeFeeRate } from '@repo/wallet-core'
import { Description, Label, Radio, RadioGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  value: NodeFeeRate
  isDisabled?: boolean
  onChange: (feeRate: NodeFeeRate) => void
}

/** Every node fee rate, in light-app's order (`Components.kt:287`); a form schema's enum. */
export const NODE_FEE_RATES = ['slow', 'normal', 'urgent'] as const satisfies readonly NodeFeeRate[]

/** The fee rate a node send starts at, as light-app's. */
export const DEFAULT_NODE_FEE_RATE: NodeFeeRate = 'normal'

/** How fast an on-chain send from the node confirms: light-app's slow / normal / urgent choice. */
export function NodeFeeRatePicker({ value, isDisabled = false, onChange }: Props) {
  const { t } = useTranslation()

  const rates = {
    slow: { name: t('Slow'), time: t('~ 1 day') },
    normal: { name: t('Normal'), time: t('~ 1 hour') },
    urgent: { name: t('Urgent'), time: t('Next block') },
  } satisfies Record<NodeFeeRate, { name: string; time: string }>

  return (
    <View className='gap-2'>
      <UiText variant='title-small'>{t('Fee rate')}</UiText>
      <RadioGroup
        accessibilityLabel={t('Fee rate')}
        value={value}
        isDisabled={isDisabled}
        onValueChange={next => {
          const feeRate = NODE_FEE_RATES.find(rate => rate === next)

          if (feeRate) onChange(feeRate)
        }}
      >
        {NODE_FEE_RATES.map(feeRate => (
          <RadioGroup.Item key={feeRate} value={feeRate}>
            <View>
              <Label>{rates[feeRate].name}</Label>
              <Description>{rates[feeRate].time}</Description>
            </View>
            <Radio />
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </View>
  )
}
