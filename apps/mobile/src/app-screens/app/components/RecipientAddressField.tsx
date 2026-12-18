import { FieldError, Label, TextArea, TextField } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'
import { View } from 'react-native'

import { logger } from '@/core/logging'
import { UiQrScanner } from '@/ui/UiQrScanner'

const log = logger.child({ module: 'qr-scanner' })

// An address has no whitespace; any a paste or a scan brings along is dropped.
const withoutWhitespace = (text: string) => text.replace(/\s/gu, '')

type Props = {
  value: string
  onChange: (text: string) => void
  onBlur: () => void
  /** A scanned code, its whitespace dropped; the form sets, touches and validates it. */
  onScan: (text: string) => void
  error: string | undefined
  label: string
  placeholder: string
  isDisabled: boolean
  ref?: ComponentProps<typeof TextArea>['ref']
  /** `Description`s under the field: how the form reads what was typed. */
  children?: ReactNode
}

/** Where a send goes: an address (or a request the form reads) typed, pasted or scanned. */
export function RecipientAddressField({
  value,
  onChange,
  onBlur,
  onScan,
  error,
  label,
  placeholder,
  isDisabled,
  ref,
  children,
}: Props) {
  return (
    <TextField isDisabled={isDisabled} isInvalid={!!error}>
      <View className='flex-row items-center justify-between gap-2'>
        <Label>{label}</Label>
        <UiQrScanner.Button
          isDisabled={isDisabled}
          onScan={scanned => onScan(withoutWhitespace(scanned))}
          onError={error => log.error('Scanning a QR code failed', error)}
        />
      </View>
      <TextArea
        ref={ref}
        value={value}
        onChangeText={text => onChange(withoutWhitespace(text))}
        onBlur={onBlur}
        placeholder={placeholder}
        autoCapitalize='none'
        autoCorrect={false}
        spellCheck={false}
        submitBehavior='blurAndSubmit'
        returnKeyType='done'
      />
      {children}
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
