import { Description, FieldError, InputGroup, Label, TextField } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiButtonPending from '@/ui/UiButton/pending'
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
  /** What is available, under the field ("Available: 1 000 sats"). */
  availableText?: string
  /** Fills the field with the most it can take. */
  onMax?: () => void
  /** "Max" unless the move names it otherwise ("Send max"). */
  maxLabel?: string
  /** The most it can take is being worked out. */
  isMaxPending?: boolean
  /** Max cannot be worked out yet, beyond the field being disabled. */
  isMaxDisabled?: boolean
  /** "0" unless an empty field means something ("Automatic"). */
  placeholder?: string
  isDisabled: boolean
  ref?: ComponentProps<typeof InputGroup.Input>['ref']
  className?: string
}

/** An amount typed in a unit, with what is available and Max. */
export function AmountField({
  value,
  onChange,
  onBlur,
  error,
  unit,
  hasDecimals,
  label,
  availableText,
  onMax,
  maxLabel,
  isMaxPending = false,
  isMaxDisabled = false,
  placeholder = '0',
  isDisabled,
  ref,
  className,
}: Props) {
  const { t } = useTranslation()

  return (
    <TextField isDisabled={isDisabled} isInvalid={!!error} className={className}>
      <View className='flex-row items-center justify-between gap-2'>
        <Label>{label ?? t('Amount')}</Label>
        {onMax && (
          <UiButtonPending
            variant='ghost'
            size='sm'
            isPending={isMaxPending}
            isDisabled={isDisabled || isMaxDisabled}
            onPress={onMax}
          >
            {maxLabel ?? t('Max')}
          </UiButtonPending>
        )}
      </View>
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
      {availableText !== undefined && <Description numberOfLines={1}>{availableText}</Description>}
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
