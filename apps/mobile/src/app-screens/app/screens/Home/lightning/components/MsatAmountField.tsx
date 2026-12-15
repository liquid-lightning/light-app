import { Button, FieldError, InputGroup, Label, TextField } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

import { type MsatDisplayAsset, useMsatFormat } from '../hooks/use-msat-format'

type Props = {
  value: string
  onChange: (text: string) => void
  onBlur: () => void
  error: string | undefined
  /** The amount's asset, which sets its unit. */
  asset: MsatDisplayAsset
  /** "Amount" unless the field names another amount (a maximum fee). */
  label?: string
  /** What is available, beside the label ("Available: 1 000 sats"). */
  availableText?: string
  /** Fills the field with the most it can take. */
  onMax?: () => void
  /** "Max" unless the move names it otherwise ("Send max"). */
  maxLabel?: string
  /** "0" unless an empty field means something ("Automatic"). */
  placeholder?: string
  isDisabled: boolean
  ref?: ComponentProps<typeof InputGroup.Input>['ref']
  className?: string
}

/** An amount typed in the user's Lightning display unit, with its unit, what is available and Max. */
export function MsatAmountField({
  value,
  onChange,
  onBlur,
  error,
  asset,
  label,
  availableText,
  onMax,
  maxLabel,
  placeholder = '0',
  isDisabled,
  ref,
  className,
}: Props) {
  const { t } = useTranslation()
  const { unitLabel, inputDecimals } = useMsatFormat()

  return (
    <TextField isDisabled={isDisabled} isInvalid={!!error} className={className}>
      <View className='flex-row items-center justify-between gap-2'>
        <Label>{label ?? t('Amount')}</Label>
        <View className='shrink flex-row items-center gap-1'>
          {availableText && (
            <UiText variant='caption1' className='text-muted shrink' numberOfLines={1}>
              {availableText}
            </UiText>
          )}
          {onMax && (
            <Button variant='ghost' size='sm' isDisabled={isDisabled} onPress={onMax}>
              <Button.Label>{maxLabel ?? t('Max')}</Button.Label>
            </Button>
          )}
        </View>
      </View>
      <InputGroup>
        <InputGroup.Input
          ref={ref}
          value={value}
          // Amounts are kept with a `.`, whatever separator the keyboard offers.
          onChangeText={text => onChange(text.replace(/,/gu, '.'))}
          onBlur={onBlur}
          placeholder={placeholder}
          keyboardType={inputDecimals(asset) > 0 ? 'decimal-pad' : 'number-pad'}
        />
        <InputGroup.Suffix isDecorative>
          <UiText variant='body-medium' className='text-muted'>
            {unitLabel(asset)}
          </UiText>
        </InputGroup.Suffix>
      </InputGroup>
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
