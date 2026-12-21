import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useUniwind } from 'uniwind'

import { BiometricAuthResults } from '@/store/modules/local-auth'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { AuthHeader } from '../AuthHeader'
import { useBiometricMethod } from '../use-biometric-method'
import { useBiometricPrompt } from './use-biometric-prompt'

// The passcode wells' press at the key's size (The Deboss Rule): lit from the
// top-left, so the upper-left wall falls into shadow and the lower-right edge
// catches the light. A press sinks the key a little deeper.
const KEY = {
  paper: {
    floor: 'rgba(0, 0, 0, 0.035)',
    walls:
      'inset 3px 5px 6px rgba(0, 0, 0, 0.22), inset -1.5px -2px 1.5px rgba(255, 255, 255, 0.95)',
    pressed:
      'inset 4px 7px 10px rgba(0, 0, 0, 0.3), inset -1.5px -2px 1.5px rgba(255, 255, 255, 0.95)',
  },
  card: {
    floor: 'rgba(255, 255, 255, 0.015)',
    walls: 'inset 3px 5px 6px rgba(0, 0, 0, 0.9), inset -1.5px -2px 4px rgba(255, 255, 255, 0.18)',
    pressed: 'inset 4px 7px 10px rgba(0, 0, 0, 1), inset -1.5px -2px 4px rgba(255, 255, 255, 0.14)',
  },
}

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
  const { theme } = useUniwind()
  const press = theme === 'dark' ? KEY.card : KEY.paper
  const { Icon, label } = useBiometricMethod()
  const { outcome, prompt } = useBiometricPrompt(authenticate, onAuthenticated)

  return (
    <>
      <AuthHeader title={title} hint={hintOf(label)} />

      <View className='mt-auto items-center pt-8'>
        {/* Holds its line while empty, as the passcode's note does. */}
        <UiText variant='body-medium' className='text-muted mb-4 min-h-6 text-center'>
          {outcome === BiometricAuthResults.Failed ? t('Authentication failed. Try again.') : null}
        </UiText>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={actionOf(label)}
          onPress={() => void prompt()}
          className='size-[120px] items-center justify-center rounded-full'
          style={{ backgroundColor: press.floor }}
        >
          {({ pressed }) => (
            <>
              <UiLucideIcon as={Icon} className='text-foreground' size={44} strokeWidth={1.5} />
              <View
                pointerEvents='none'
                className='absolute inset-0 rounded-full'
                style={{ boxShadow: pressed ? press.pressed : press.walls }}
              />
            </>
          )}
        </Pressable>
        {/* The key's name, under it; the key itself carries it for screen readers. */}
        <UiText
          variant='body-large'
          className='mt-4 font-medium'
          importantForAccessibility='no'
          accessibilityElementsHidden
        >
          {actionOf(label)}
        </UiText>
        {footer && <View className='mt-14'>{footer}</View>}
      </View>
    </>
  )
}
