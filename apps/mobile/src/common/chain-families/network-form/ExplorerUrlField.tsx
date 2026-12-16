import { Description, FieldError, Input, Label, TextField } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  value: string
  onChange: (url: string) => void
  onBlur: () => void
  error: string | undefined
  isDisabled: boolean
  /** An explorer of the family's mainnet, as an example. */
  placeholder: string
  ref?: ComponentProps<typeof Input>['ref']
}

/** The block explorer a network's “View on explorer” links lead to. */
export function ExplorerUrlField({
  value,
  onChange,
  onBlur,
  error,
  isDisabled,
  placeholder,
  ref,
}: Props) {
  const { t } = useTranslation()

  return (
    <TextField isDisabled={isDisabled} isInvalid={error !== undefined}>
      <Label>{t('Explorer URL')}</Label>
      <Input
        ref={ref}
        value={value}
        onChangeText={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        autoCapitalize='none'
        autoCorrect={false}
        spellCheck={false}
        keyboardType='url'
      />
      <Description>{t('Where the “View on explorer” links lead.')}</Description>
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
