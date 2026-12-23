import * as Clipboard from 'expo-clipboard'
import { useTranslation } from 'react-i18next'

import { emitter } from '@/core'

/**
 * Copies a value the user needs elsewhere and says how it went: `copiedMessage` once it is on
 * the clipboard, the clipboard's failure otherwise.
 */
export function useCopyToClipboard() {
  const { t } = useTranslation()

  return async (value: string, copiedMessage: string) => {
    try {
      await Clipboard.setStringAsync(value)

      void emitter.emit('success', { message: copiedMessage })
    } catch {
      void emitter.emit('error', { message: t("Couldn't copy to the clipboard.") })
    }
  }
}
