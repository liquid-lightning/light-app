import type { NodeFeeRate } from '@repo/wallet-core'
import { type BottomSheetRef, Description, Label, Radio, RadioGroup } from 'heroui-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { EditableFact } from '@/common/EditableFact'
import { UiText } from '@/ui/UiText'

// Every node fee rate, in light-app's order (`Components.kt:287`).
const NODE_FEE_RATES = ['slow', 'normal', 'urgent'] as const satisfies readonly NodeFeeRate[]

/** The fee rate a node send starts at, as light-app's. */
export const DEFAULT_NODE_FEE_RATE: NodeFeeRate = 'normal'

type Props = {
  value: NodeFeeRate
  isDisabled: boolean
  onChange: (feeRate: NodeFeeRate) => void
}

/** How fast a send from the node confirms, as a fact of its review; a press picks another speed. */
export function FeeRateRow({ value, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)
  const rates = {
    slow: { name: t('Slow'), time: t('~ 1 day') },
    normal: { name: t('Normal'), time: t('~ 1 hour') },
    urgent: { name: t('Urgent'), time: t('Next block') },
  } satisfies Record<NodeFeeRate, { name: string; time: string }>

  return (
    <EditableFact
      ref={sheetRef}
      label={t('Fee speed')}
      value={rates[value].name}
      detail={
        <UiText variant='body-medium' className='text-muted'>
          {rates[value].time}
        </UiText>
      }
      isDisabled={isDisabled}
    >
      <RadioGroup
        accessibilityLabel={t('Fee speed')}
        value={value}
        onValueChange={next => {
          const feeRate = NODE_FEE_RATES.find(rate => rate === next)

          if (feeRate) onChange(feeRate)
          sheetRef.current?.dismiss().catch(() => {})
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
    </EditableFact>
  )
}
