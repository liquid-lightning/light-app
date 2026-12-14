import { Button } from 'heroui-native'
import { AlertTriangleIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { logger } from '@/core/logging'
import { BiometricAuthResults } from '@/store/modules/local-auth'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiIconBadge } from '@/ui/UiIconBadge'
import { UiText } from '@/ui/UiText'

import { useBiometricMethod } from '../use-biometric-method'

const log = logger.child({ module: 'local-auth-form' })

type Props = {
  title: string
  /** The hint under the title; receives the biometric method's name. */
  hintOf: (method: string) => string
  authenticate: () => Promise<BiometricAuthResults>
  /** Absent when success needs nothing beyond what `authenticate` did. */
  onAuthenticated?: () => void
  /** Switches to the passcode; absent when no passcode is enabled. */
  onUsePasscode?: () => void
  /** Actions at the bottom. */
  footer?: ReactNode
}

/** The biometric prompt, opened as soon as the step shows and again on demand. */
export function BiometricStep({
  title,
  hintOf,
  authenticate,
  onAuthenticated,
  onUsePasscode,
  footer,
}: Props) {
  const { t } = useTranslation()
  const { Icon, label } = useBiometricMethod()
  // How the last prompt ended without success; `null` before any.
  const [outcome, setOutcome] = useState<BiometricAuthResults | null>(null)

  const prompt = useCallback(async () => {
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
  }, [authenticate, onAuthenticated])

  // The system prompt is an imperative native call: it opens once, when the step mounts.
  const didPrompt = useRef(false)
  useEffect(() => {
    if (didPrompt.current) return
    didPrompt.current = true
    void prompt()
  }, [prompt])

  return (
    <>
      <View className='my-auto items-center py-6'>
        <Pressable
          onPress={() => void prompt()}
          accessibilityRole='button'
          accessibilityLabel={hintOf(label)}
          className='mb-6'
        >
          <UiIconBadge icon={Icon} tone='accent' size={56} />
        </Pressable>

        <UiText variant='headline-medium' className='text-foreground mb-2 text-center'>
          {title}
        </UiText>

        <UiText variant='body-medium' className='text-muted text-center'>
          {hintOf(label)}
        </UiText>

        {outcome === BiometricAuthResults.Failed && (
          <View className='mt-6 flex-row items-center gap-2'>
            <UiLucideIcon as={AlertTriangleIcon} className='text-danger' size={18} />
            <UiText variant='body-small' className='text-danger'>
              {t('Authentication failed. Try again.')}
            </UiText>
          </View>
        )}
      </View>

      <View className='gap-3 pb-2'>
        {outcome !== null && (
          <Button size='lg' onPress={() => void prompt()}>
            {t('Try Again')}
          </Button>
        )}
        {onUsePasscode && (
          <Button size='lg' variant='secondary' onPress={onUsePasscode}>
            {t('Use Passcode Instead')}
          </Button>
        )}
        {footer}
      </View>
    </>
  )
}
