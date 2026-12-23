import type { FeeSpeed, TransferQuote } from '@repo/wallet-core'
import type { BottomSheetRef } from 'heroui-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { EditableFact } from '@/app-screens/app/components/EditableFact'
import { FamilyFeeDetails } from '@/common/chain-families'
import { FeeSpeedPicker, feeSpeedOptionsOf, useFeeSpeedNames } from '@/common/FeeSpeedPicker'

type Props = {
  quotes: readonly TransferQuote[]
  value: FeeSpeed
  isDisabled: boolean
  onChange: (speed: FeeSpeed) => void
}

/** How fast the transfer confirms, as a fact of its review; a press picks another speed. */
export function FeeSpeedRow({ quotes, value, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const names = useFeeSpeedNames()
  const sheetRef = useRef<BottomSheetRef>(null)
  const quote = quotes.find(candidate => candidate.speed === value)

  return (
    <EditableFact
      ref={sheetRef}
      label={t('Fee speed')}
      value={names[value]}
      detail={quote && <FamilyFeeDetails fee={quote} />}
      isDisabled={isDisabled}
    >
      <FeeSpeedPicker
        value={value}
        options={feeSpeedOptionsOf(quotes)}
        isDisabled={isDisabled}
        onChange={speed => {
          onChange(speed)
          sheetRef.current?.dismiss().catch(() => {})
        }}
      />
    </EditableFact>
  )
}
