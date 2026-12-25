import { FieldError, InputGroup, Label, TextField } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { UiText } from '@/ui/UiText'

type Props = {
  value: string
  /** The typed amount, kept with a `.` whatever separator the keyboard offers. */
  onChange: (text: string) => void
  onBlur: () => void
  error: string | undefined
  /** The unit after the amount, such as a symbol or "sat". */
  unit: string
  /** Whether the amount takes decimals, which picks the keyboard. */
  hasDecimals: boolean
  /** "Amount" unless the field names another amount (a maximum fee). */
  label?: string
  /** "0" unless an empty field means something ("Automatic"). */
  placeholder?: string
  isDisabled: boolean
  ref?: ComponentProps<typeof InputGroup.Input>['ref']
}

/** A limit or a part of an amount, typed in a sheet; what a page is about is `AmountEntry`'s. */
export function AmountField({
  value,
  onChange,
  onBlur,
  error,
  unit,
  hasDecimals,
  label,
  placeholder = '0',
  isDisabled,
  ref,
}: Props) {
  const { t } = useTranslation()

  return (
    <TextField isDisabled={isDisabled} isInvalid={!!error}>
      <Label>{label ?? t('Amount')}</Label>
      <InputGroup>
        <InputGroup.Input
          ref={ref}
          value={value}
          onChangeText={text => onChange(text.replace(/,/gu, '.'))}
          onBlur={onBlur}
          placeholder={placeholder}
          accessibilityLabel={label ?? t('Amount')}
          keyboardType={hasDecimals ? 'decimal-pad' : 'number-pad'}
        />
        <InputGroup.Suffix isDecorative>
          <UiText variant='body-medium' className='text-muted'>
            {unit}
          </UiText>
        </InputGroup.Suffix>
      </InputGroup>
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
