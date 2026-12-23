import { type BottomSheetRef, Label, Radio, RadioGroup } from 'heroui-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { EditableFact } from '@/app-screens/app/components/EditableFact'

const HOUR = 3_600
const DAY = 24 * HOUR

/** How long an invoice can be paid unless the person says otherwise: the node's own default. */
export const DEFAULT_EXPIRY_SECS = 7 * DAY

type Props = {
  /** In seconds, one of the offered terms. */
  value: number
  isDisabled: boolean
  onChange: (expirySecs: number) => void
}

/** How long the invoice can be paid; a press picks another term. */
export function ExpiryRow({ value, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)
  const terms = [
    { secs: HOUR, label: t('1 hour') },
    { secs: DAY, label: t('1 day') },
    { secs: DEFAULT_EXPIRY_SECS, label: t('7 days') },
    { secs: 30 * DAY, label: t('30 days') },
  ]

  return (
    <EditableFact
      ref={sheetRef}
      label={t('Expiry')}
      value={terms.find(({ secs }) => secs === value)?.label ?? ''}
      isDisabled={isDisabled}
    >
      <RadioGroup
        accessibilityLabel={t('Expiry')}
        value={String(value)}
        onValueChange={next => {
          onChange(Number(next))
          sheetRef.current?.dismiss().catch(() => {})
        }}
      >
        {terms.map(({ secs, label }) => (
          <RadioGroup.Item key={secs} value={String(secs)}>
            <Label>{label}</Label>
            <Radio />
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </EditableFact>
  )
}
