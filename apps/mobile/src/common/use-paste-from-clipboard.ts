import * as Clipboard from 'expo-clipboard'
import { useTranslation } from 'react-i18next'

import { emitter } from '@/core'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'paste' })

/** Reads the clipboard's text; null when there is none or it can't be read, which a toast says. */
export function usePasteFromClipboard() {
  const { t } = useTranslation()

  return async (): Promise<string | null> => {
    try {
      const text = await Clipboard.getStringAsync()

      if (text.trim() !== '') return text

      void emitter.emit('warning', { message: t('The clipboard is empty.') })
    } catch (error) {
      log.error('Reading the clipboard failed', error)
      void emitter.emit('error', { message: t("Couldn't read the clipboard.") })
    }

    return null
  }
}
