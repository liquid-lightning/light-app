import { useCallback, useEffect, useRef, useState } from 'react'

import { logger } from '@/core/logging'
import { BiometricAuthResults } from '@/store/modules/local-auth'

const log = logger.child({ module: 'local-auth-form' })

/**
 * The system biometric prompt: opened once as soon as `authenticate` is given,
 * and again on demand. Absent `authenticate`, nothing prompts.
 */
export function useBiometricPrompt(
  authenticate: (() => Promise<BiometricAuthResults>) | undefined,
  onAuthenticated?: () => void,
) {
  // How the last prompt ended without success; `null` before any.
  const [outcome, setOutcome] = useState<BiometricAuthResults | null>(null)
  // Whether any prompt ended without success, cancelled ones included; it stays
  // through the next prompt, so what it shows does not blink.
  const [isRetryDue, setIsRetryDue] = useState(false)

  const prompt = useCallback(async () => {
    if (!authenticate) return

    setOutcome(null)

    let result: BiometricAuthResults

    try {
      result = await authenticate()
    } catch (error) {
      log.error('Biometric authentication failed', error)
      result = BiometricAuthResults.Failed
    }

    if (result === BiometricAuthResults.Succeeded) {
      onAuthenticated?.()
      return
    }

    setOutcome(result)
    setIsRetryDue(true)
  }, [authenticate, onAuthenticated])

  // The system prompt is an imperative native call: it opens once, by itself.
  const didPrompt = useRef(false)
  useEffect(() => {
    if (!authenticate || didPrompt.current) return
    didPrompt.current = true
    void prompt()
  }, [authenticate, prompt])

  return { outcome, isRetryDue, prompt }
}
