import { FieldError, Input, Label, TextField } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { MAX_NETWORK_NAME_LENGTH } from './network-form-schema'

type Props = {
  value: string
  onChange: (name: string) => void
  onBlur: () => void
  error: string | undefined
  isDisabled: boolean
  ref?: ComponentProps<typeof Input>['ref']
}

/** The name a new network gets. */
export function NetworkNameField({ value, onChange, onBlur, error, isDisabled, ref }: Props) {
  const { t } = useTranslation()

  return (
    <TextField isDisabled={isDisabled} isInvalid={error !== undefined}>
      <Label>{t('Network name')}</Label>
      <Input
        ref={ref}
        value={value}
        onChangeText={onChange}
        onBlur={onBlur}
        maxLength={MAX_NETWORK_NAME_LENGTH}
        returnKeyType='next'
      />
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
