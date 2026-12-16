import { delay } from 'es-toolkit'
import { useCallback, useState } from 'react'

const COPIED_STATE_MS = 2_000

/**
 * Copies text with the async Clipboard API and exposes a short-lived
 * `isCopied` flag. Rejects (e.g. permission denied, insecure context) so the
 * calling interaction decides on feedback.
 */
export function useCopyToClipboard() {
  const [isCopied, setIsCopied] = useState(false)

  const copy = useCallback(async (value: string) => {
    await navigator.clipboard.writeText(value)
    setIsCopied(true)
    await delay(COPIED_STATE_MS)
    setIsCopied(false)
  }, [])

  return { copy, isCopied }
}
