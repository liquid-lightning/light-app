import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { BiometricAuthResults } from '@/store/modules/local-auth'
import { UiText } from '@/ui/UiText'

import { AuthHeader } from '../AuthHeader'
import { BiometricKey } from '../BiometricKey'
import { useBiometricMethod } from '../use-biometric-method'
import { useBiometricPrompt } from './use-biometric-prompt'

type Props = {
  title: string
  /** The hint under the title; receives the biometric method's name. */
  hintOf: (method: string) => string
  /** The action's label; receives the biometric method's name. */
  actionOf: (method: string) => string
  authenticate: () => Promise<BiometricAuthResults>
  /** Absent when success needs nothing beyond what `authenticate` did. */
  onAuthenticated?: () => void
  /** Actions under the key. */
  footer?: ReactNode
}

/**
 * Biometrics as the only method: the prompt opens as soon as the step shows,
 * and the one key, pressed into the page where the number pad would be, opens
 * it again.
 */
export function BiometricStep({
  title,
  hintOf,
  actionOf,
  authenticate,
  onAuthenticated,
  footer,
}: Props) {
  const { t } = useTranslation()
  const { label } = useBiometricMethod()
  const { outcome, prompt } = useBiometricPrompt(authenticate, onAuthenticated)

  return (
    <>
      <AuthHeader title={title} hint={hintOf(label)} />

      <View className='mt-auto items-center pt-8'>
        {/* Holds its line while empty, as the passcode's note does. */}
        <UiText variant='body-medium' className='text-muted mb-4 min-h-6 text-center'>
          {outcome === BiometricAuthResults.Failed ? t('Authentication failed. Try again.') : null}
        </UiText>
        <BiometricKey action={actionOf(label)} onPress={() => void prompt()} />
        {footer && <View className='mt-14'>{footer}</View>}
      </View>
    </>
  )
}
