import { AlertTriangleIcon, LockKeyholeIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { localAuthStore, MAX_ATTEMPTS } from '@/store/modules/local-auth'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiIconBadge } from '@/ui/UiIconBadge'
import UiNumPad from '@/ui/UiNumPad'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'local-auth-form' })

const PASSCODE_LENGTH = 4
// How long a wrong entry stays red before the dots clear.
const WRONG_ENTRY_MS = 500

type Props = {
  title: string
  hint: string
  /** Resolves whether the passcode is right; rejects when it cannot be checked at all. */
  authenticate: (passcode: string) => Promise<boolean>
  /** Absent when success needs nothing beyond what `authenticate` did. */
  onAuthenticated?: () => void
  /** The biometric key in the number pad, when biometrics are enabled too. */
  biometricKey?: ReactNode
  /** Actions under the number pad. */
  footer?: ReactNode
}

/** The passcode entry: four digits, the attempts left, and the number pad. */
export function PasscodeStep({
  title,
  hint,
  authenticate,
  onAuthenticated,
  biometricKey,
  footer,
}: Props) {
  const { t } = useTranslation()
  const attemptsLeft = localAuthStore.useLocalAuthStore(state => state.attemptsLeft)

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

  return (
    <>
      <View className='mt-8 items-center'>
        <UiIconBadge icon={LockKeyholeIcon} tone='accent' size={28} className='mb-5' />

        <UiText variant='headline-small' className='text-foreground mb-2 text-center'>
          {title}
        </UiText>

        <UiText variant='body-small' className='text-muted text-center'>
          {hint}
        </UiText>
      </View>

      <View className='mt-8 items-center'>
        <View className='bg-surface flex-row gap-5 rounded-2xl px-8 py-5'>
          {Array.from({ length: PASSCODE_LENGTH }).map((_, i) => (
            <PasscodeDot key={i} filled={i < passcode.length} hasError={hasError} />
          ))}
        </View>

        {attemptsLeft < MAX_ATTEMPTS && (
          <View className='mt-4 flex-row items-center gap-2'>
            <UiLucideIcon as={AlertTriangleIcon} className='text-danger' size={16} />
            <UiText variant='caption1' className='text-danger'>
              {t('{{count}} attempt remaining', { count: attemptsLeft })}
            </UiText>
          </View>
        )}
      </View>

      <View className='mt-auto pt-8'>
        <UiNumPad
          value={passcode}
          setValue={handleSetPasscode}
          className='mb-6'
          extra={biometricKey}
        />
        {footer}
      </View>
    </>
  )
}

type PasscodeDotProps = {
  filled: boolean
  hasError: boolean
}

function PasscodeDot({ filled, hasError }: PasscodeDotProps) {
  return (
    <View
      className={cn(
        'size-4 rounded-full border-2 transition-all',
        hasError && 'border-danger bg-danger',
        !hasError && filled && 'border-accent bg-accent',
        !hasError && !filled && 'border-muted bg-transparent',
      )}
    />
  )
}
