import { FieldError, TextField } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

import { RecipientTextArea } from '../RecipientTextArea'
import { PasteOrScan } from './components/PasteOrScan'

type Props = {
  /** Heads the step and names the field: "Recipient". */
  title: string
  placeholder: string
  value: string
  onChange: (text: string) => void
  onBlur: () => void
  /** Text pasted or scanned, as it came: the step fills the field with it and goes on by itself. */
  onTake: (text: string) => void
  error: string | undefined
  /** What the text turned out to be, under the field. */
  note?: ReactNode
  isDisabled: boolean
  ref?: ComponentProps<typeof RecipientTextArea>['ref']
}

/** The step that asks whom a move is for: typed, pasted or scanned. */
export function RecipientEntry({
  title,
  placeholder,
  value,
  onChange,
  onBlur,
  onTake,
  error,
  note,
  isDisabled,
  ref,
}: Props) {
  return (
    <View className='gap-3'>
      <UiText variant='headline-small'>{title}</UiText>
      <TextField isDisabled={isDisabled} isInvalid={error !== undefined}>
        <RecipientTextArea
          ref={ref}
          value={value}
          onChangeText={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          accessibilityLabel={title}
        />
        <FieldError>{error}</FieldError>
      </TextField>
      {note}
      <PasteOrScan isDisabled={isDisabled} onTake={onTake} />
    </View>
  )
}
