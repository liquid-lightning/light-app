import { TextArea } from 'heroui-native'
import type { ComponentProps } from 'react'

type Props = Omit<
  ComponentProps<typeof TextArea>,
  'autoCapitalize' | 'autoCorrect' | 'spellCheck' | 'submitBehavior'
>

/** An address or a request as typed, pasted or scanned: it has no whitespace, so any is dropped. */
export const recipientText = (text: string) => text.replace(/\s/gu, '')

/** The control of a recipient's field, inside a `TextField`; it reports text as `recipientText`. */
export function RecipientTextArea({ onChangeText, ...rest }: Props) {
  return (
    <TextArea
      returnKeyType='done'
      {...rest}
      onChangeText={text => onChangeText?.(recipientText(text))}
      autoCapitalize='none'
      autoCorrect={false}
      spellCheck={false}
      submitBehavior='blurAndSubmit'
    />
  )
}
