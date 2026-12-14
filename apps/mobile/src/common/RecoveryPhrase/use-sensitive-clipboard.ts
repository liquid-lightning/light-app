import * as Clipboard from 'expo-clipboard'
import { useCallback, useRef } from 'react'

const CLIPBOARD_CLEAR_DELAY_MS = 60_000

/**
 * Copies a secret and takes it back after CLIPBOARD_CLEAR_DELAY_MS. Leaving the
 * screen does not clear it early, so the phrase can still be pasted elsewhere
 * within that minute. The clipboard is not read back first: reading it raises
 * the system paste prompt on iOS.
 */
export function useSensitiveClipboard() {
  const clearTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  return useCallback(async (text: string) => {
    await Clipboard.setStringAsync(text, {
      android: { isSensitive: true },
      ios: { localOnly: true, expiresAt: new Date(Date.now() + CLIPBOARD_CLEAR_DELAY_MS) },
    })

    clearTimeout(clearTimer.current)
    clearTimer.current = setTimeout(
      () => void Clipboard.setStringAsync(''),
      CLIPBOARD_CLEAR_DELAY_MS,
    )
  }, [])
}
