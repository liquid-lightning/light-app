import { Button } from 'heroui-native'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { BiometricAuthResults, localAuthStore, MAX_ATTEMPTS } from '@/store/modules/local-auth'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiNumPad from '@/ui/UiNumPad'
import { UiText } from '@/ui/UiText'

import { AuthHeader } from '../AuthHeader'
import { PasscodeWells } from '../PasscodeWells'
import { useBiometricMethod } from '../use-biometric-method'
import { LockoutCountdown } from './LockoutCountdown'
import { PressedTime } from './PressedTime'
import { useBiometricPrompt } from './use-biometric-prompt'

const log = logger.child({ module: 'local-auth-form' })

const PASSCODE_LENGTH = 4
// How long a wrong entry stays red before the wells clear.
const WRONG_ENTRY_MS = 500

type Props = {
  title: string
  hint: string
  /** Resolves whether the passcode is right; rejects when it cannot be checked at all. */
  authenticate: (passcode: string) => Promise<boolean>
  /** Absent when success needs nothing beyond what `authenticate` did. */
  onAuthenticated?: () => void
  /** Biometrics on top of the passcode: prompted at once, and again from the pad's key. */
  authenticateWithBiometrics?: () => Promise<BiometricAuthResults>
  /** When a timed lockout ends; `null` while none runs. */
  lockDeadline: number | null
  onLockExpired: () => void
  /** Actions under the number pad. */
  footer?: ReactNode
}

/**
 * The passcode entry: four wells and the number pad. A timed lockout keeps the
 * layout: the wells give way to a pressed countdown and the pad rests until it
 * ends. The lockout outranks biometrics too.
 */
export function PasscodeStep({
  title,
  hint,
  authenticate,
  onAuthenticated,
  authenticateWithBiometrics,
  lockDeadline,
  onLockExpired,
  footer,
}: Props) {
  const { t } = useTranslation()
  const attemptsLeft = localAuthStore.useLocalAuthStore(state => state.attemptsLeft)
  const { Icon: BiometricIcon, label: biometricLabel } = useBiometricMethod()

  const isLockedOut = lockDeadline !== null
  const biometric = useBiometricPrompt(
    isLockedOut ? undefined : authenticateWithBiometrics,
    onAuthenticated,
  )

  const [passcode, setPasscode] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [hasError, setHasError] = useState(false)

  const submit = async (value: string) => {
    setIsVerifying(true)

    try {
      if (await authenticate(value)) {
        onAuthenticated?.()
        return
      }
    } catch (error) {
      // A missing or unreadable stored passcode is a broken invariant, not a
      // wrong entry: it does not consume one of the user's attempts.
      log.error('Verifying the stored passcode failed', error)

      void emitter.emit('error', {
        message: t('Your passcode could not be verified. Reset the app to set it up again.'),
      })

      setPasscode('')
      return
    } finally {
      setIsVerifying(false)
    }

    setHasError(true)
    setTimeout(() => {
      setPasscode('')
      setHasError(false)
    }, WRONG_ENTRY_MS)
  }

  // Keys pressed while the passcode is checked, or while a wrong one shows, are ignored.
  const handleSetPasscode = (value: string) => {
    if (isVerifying || hasError || value.length > PASSCODE_LENGTH) return

    setPasscode(value)

    if (value.length === PASSCODE_LENGTH) void submit(value)
  }

  const note = (() => {
    if (isLockedOut) return t('Each wrong try makes the next wait longer.')

    if (attemptsLeft < MAX_ATTEMPTS) {
      return t('{{count}} tries left', { count: attemptsLeft })
    }

    if (biometric.outcome === BiometricAuthResults.Failed) {
      return t('Authentication failed. Try again.')
    }

    return null
  })()

  return (
    <>
      {lockDeadline !== null ? (
        <AuthHeader title={t('Too many tries')} hint={t('Try again when the timer ends.')} />
      ) : (
        <AuthHeader title={title} hint={hint} />
      )}

      {/* The state is the pad's top row: its note, then the wells right on the keys. */}
      <View className='mt-auto gap-2 pt-8'>
        <View className='mb-2 gap-2'>
          {/* Holds its line while empty, so a note never moves the wells. */}
          <UiText variant='body-medium' className='text-muted min-h-6'>
            {note}
          </UiText>
          {lockDeadline !== null ? (
            <LockoutCountdown key={lockDeadline} deadline={lockDeadline} onFinish={onLockExpired}>
              {time => <PressedTime time={time} />}
            </LockoutCountdown>
          ) : (
            <PasscodeWells length={PASSCODE_LENGTH} entered={passcode.length} hasError={hasError} />
          )}
        </View>
        <UiNumPad
          value={passcode}
          onValueChange={handleSetPasscode}
          deleteLabel={t('Delete')}
          isDisabled={isLockedOut}
          extra={
            authenticateWithBiometrics && (
              <Button
                variant='ghost'
                isIconOnly
                isDisabled={isLockedOut}
                onPress={() => void biometric.prompt()}
                accessibilityLabel={biometricLabel}
                className='self-center'
              >
                <UiLucideIcon as={BiometricIcon} className='text-accent' size={26} />
              </Button>
            )
          }
        />
        {footer}
      </View>
    </>
  )
}
