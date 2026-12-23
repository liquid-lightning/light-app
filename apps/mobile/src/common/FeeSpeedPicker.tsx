import { FEE_SPEEDS, type FeeSpeed, type TransferQuote } from '@repo/wallet-core'
import { Label, Radio, RadioGroup } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { FamilyFeeDetails } from '@/common/chain-families'
import { useFormatUnits } from '@/common/use-format-units'
import { UiText } from '@/ui/UiText'

/**
 * A transfer quoted at one speed: `fee` in the base units of the chain's fee asset, `wait` how
 * long it takes to confirm, as its family tells it (`FamilyFeeDetails`).
 */
export type FeeSpeedOption = { fee: string; speed: FeeSpeed; wait: ReactNode }

/** The options of a wallet transfer's quotes, each wait as the quote's family tells it. */
export function feeSpeedOptionsOf(quotes: readonly TransferQuote[]): FeeSpeedOption[] {
  return quotes.map(quote => ({
    fee: quote.fee,
    speed: quote.speed,
    wait: <FamilyFeeDetails fee={quote} />,
  }))
}

// Fastest first: a speed's wait is that of the fastest speed costing no more.
const FASTEST_FIRST = [...FEE_SPEEDS].reverse()

type Props = {
  value: FeeSpeed
  options: readonly FeeSpeedOption[]
  isDisabled: boolean
  onChange: (speed: FeeSpeed) => void
}

const isFeeSpeed = (value: string): value is FeeSpeed =>
  (FEE_SPEEDS as readonly string[]).includes(value)

/** What each fee speed is called. */
export function useFeeSpeedNames() {
  const { t } = useTranslation()

  return {
    slow: t('Slow'),
    normal: t('Normal'),
    fast: t('Fast'),
  } satisfies Record<FeeSpeed, string>
}

/** The fee speeds the transfer was quoted at, with the selected one's fee. */
export function FeeSpeedPicker({ value, options, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const formatUnits = useFormatUnits()
  const names = useFeeSpeedNames()

  const optionAt = (speed: FeeSpeed) => options.find(option => option.speed === speed)
  const selectedFee = optionAt(value)?.fee

  // Two speeds costing the same confirm equally fast, so both show the faster wait.
  const waitOf = (option: FeeSpeedOption) =>
    FASTEST_FIRST.map(optionAt).find(
      candidate => candidate !== undefined && BigInt(candidate.fee) <= BigInt(option.fee),
    ) ?? option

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
        value={value}
        isDisabled={isDisabled}
        onValueChange={next => {
          if (isFeeSpeed(next)) onChange(next)
        }}
      >
        {FEE_SPEEDS.map(optionAt).map(
          option =>
            option && (
              <RadioGroup.Item key={option.speed} value={option.speed}>
                <View>
                  <Label>{names[option.speed]}</Label>
                  {waitOf(option).wait}
                </View>
                <Radio />
              </RadioGroup.Item>
            ),
        )}
      </RadioGroup>
    </View>
  )
}
