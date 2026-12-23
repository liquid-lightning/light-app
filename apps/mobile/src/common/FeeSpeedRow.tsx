import type { FeeSpeed } from '@repo/wallet-core'
import type { BottomSheetRef } from 'heroui-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { EditableFact } from '@/common/EditableFact'
import { type FeeSpeedOption, FeeSpeedPicker, useFeeSpeedNames } from '@/common/FeeSpeedPicker'

type Props = {
  options: readonly FeeSpeedOption[]
  value: FeeSpeed
  isDisabled: boolean
  onChange: (speed: FeeSpeed) => void
}

/** How fast a transaction confirms, as a fact of its review; a press picks another speed. */
export function FeeSpeedRow({ options, value, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const names = useFeeSpeedNames()
  const sheetRef = useRef<BottomSheetRef>(null)

  return (
    <EditableFact
      ref={sheetRef}
      label={t('Fee speed')}
      value={names[value]}
      detail={options.find(({ speed }) => speed === value)?.wait}
      isDisabled={isDisabled}
    >
      <FeeSpeedPicker
        value={value}
        options={options}
        isDisabled={isDisabled}
        onChange={speed => {
          onChange(speed)
          sheetRef.current?.dismiss().catch(() => {})
        }}
      />
    </EditableFact>
  )
}
