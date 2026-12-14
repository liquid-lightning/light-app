import { LIQUID_FEE_TARGET_BLOCKS, type TransferQuote } from '@repo/wallet-core'
import { Description, Label, Radio, RadioGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useFormatUnits } from '@/helpers/use-format-units'
import { UiText } from '@/ui/UiText'

type TargetBlocks = (typeof LIQUID_FEE_TARGET_BLOCKS)[number]

// Fastest first: a speed's wait is that of the fastest speed costing no more.
const FASTEST_FIRST = [...LIQUID_FEE_TARGET_BLOCKS].sort((left, right) => left - right)

type Props = {
  value: number
  quotes: readonly Pick<TransferQuote, 'feeSats' | 'targetBlocks'>[]
  isDisabled: boolean
  onChange: (targetBlocks: number) => void
}

/** The fee speeds the transfer was quoted at, with the selected one's fee. */
export function FeeSpeedPicker({ value, quotes, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const formatUnits = useFormatUnits()

  const speeds = {
    60: { name: t('Slow'), time: t('~ 1 hour') },
    10: { name: t('Normal'), time: t('~ 10 min') },
    1: { name: t('Fast'), time: t('~ 1 min') },
  } satisfies Record<TargetBlocks, { name: string; time: string }>

  const feeAt = (targetBlocks: number) =>
    quotes.find(quote => quote.targetBlocks === targetBlocks)?.feeSats
  const selectedFee = feeAt(value)

  // Two speeds costing the same confirm equally fast, so both show the faster wait.
  const timeAt = (targetBlocks: TargetBlocks) => {
    const paid = BigInt(feeAt(targetBlocks) ?? 0)
    const fastest = FASTEST_FIRST.find(candidate => {
      const fee = feeAt(candidate)

      return fee !== undefined && BigInt(fee) <= paid
    })

    return speeds[fastest ?? targetBlocks].time
  }

  return (
    <View className='gap-2'>
      <View className='flex-row items-center justify-between gap-2'>
        <UiText variant='title-small'>{t('Network fee')}</UiText>
        {selectedFee !== undefined && (
          <UiText variant='body-medium'>
            {t('{{fee}} sats', { fee: formatUnits(selectedFee, 0) })}
          </UiText>
        )}
      </View>
      <RadioGroup
        accessibilityLabel={t('Fee speed')}
        value={String(value)}
        isDisabled={isDisabled}
        onValueChange={next => onChange(Number(next))}
      >
        {LIQUID_FEE_TARGET_BLOCKS.map(targetBlocks => (
          <RadioGroup.Item key={targetBlocks} value={String(targetBlocks)}>
            <View>
              <Label>{speeds[targetBlocks].name}</Label>
              <Description>{timeAt(targetBlocks)}</Description>
            </View>
            <Radio />
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </View>
  )
}
