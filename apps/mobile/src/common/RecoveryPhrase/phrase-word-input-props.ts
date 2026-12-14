import { Platform, type TextInputProps } from 'react-native'

/**
 * A recovery-phrase word must not reach autocorrect, autofill, spellcheck or
 * the keyboard's learned words. Android's `visible-password` keyboard is the
 * one that skips suggestions and learning.
 */
export const PHRASE_WORD_INPUT_PROPS = {
  autoCapitalize: 'none',
  autoComplete: 'off',
  autoCorrect: false,
  spellCheck: false,
  textContentType: 'none',
  importantForAutofill: 'no',
  keyboardType: Platform.OS === 'android' ? 'visible-password' : 'default',
} as const satisfies TextInputProps
