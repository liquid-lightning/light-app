import { FieldError, Label, TextField } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'
import { View } from 'react-native'

import { logger } from '@/core/logging'
import { UiQrScanner } from '@/ui/UiQrScanner'

import { recipientText, RecipientTextArea } from './RecipientTextArea'

const log = logger.child({ module: 'qr-scanner' })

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
  ref?: ComponentProps<typeof RecipientTextArea>['ref']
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
          onScan={scanned => onScan(recipientText(scanned))}
          onError={error => log.error('Scanning a QR code failed', error)}
        />
      </View>
      <RecipientTextArea
        ref={ref}
        value={value}
        onChangeText={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
      />
      {children}
      <FieldError>{error}</FieldError>
    </TextField>
  )
}
