import { RotateCcwIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { BiometricStatuses, localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { BiometricStep } from './components/BiometricStep'
import { LockoutStep } from './components/LockoutStep'
import { PasscodeStep } from './components/PasscodeStep'
import { LocalAuthPurposes } from './purposes'
import { useBiometricMethod } from './use-biometric-method'

type Props = {
  /** The escape out of a lockout: resetting the wallet together with local auth. */
  onReset: () => void
} & (
  | { purpose: LocalAuthPurposes.Unlock }
  | {
      purpose: LocalAuthPurposes.Confirm
      /** What is being confirmed, shown as the title. */
      reason: string
      onConfirmed: () => void
    }
)

/**
 * Local auth with whichever methods the user enabled: only one of them is
 * guaranteed. Biometrics come first when enabled, the passcode is their
 * fallback or the only method; a lockout from wrong passcodes outranks both.
 *
 * Unlocking and confirming share the form and the attempt counter. They differ
 * in what success does: an unlock opens the wallet session (the lockscreen
 * goes away with the lock), a confirmation leaves the lock as it is and calls
 * `onConfirmed`.
 * The form fills the slot its parent places it in.
 */
export function LocalAuthForm(props: Props) {
  const { t } = useTranslation()
  const biometricStatus = localAuthStore.useLocalAuthStore(state => state.biometricStatus)
  const passcodeStatus = localAuthStore.useLocalAuthStore(state => state.passcodeStatus)
  const lockDeadline = localAuthStore.useLocalAuthStore(state => state.lockDeadline)
  const isPermanentlyLocked = localAuthStore.useLocalAuthStore(state => state.isPermanentlyLocked)
  const checkLockDeadline = localAuthStore.useCheckLockDeadline()
  const tryUnlockWithPasscode = localAuthStore.useTryUnlockWithPasscode()
  const tryUnlockWithBiometrics = localAuthStore.useTryUnlockWithBiometrics()
  const openWalletSession = useOpenWalletSession()
  const { Icon: BiometricIcon, label: biometricLabel } = useBiometricMethod()

  const [isUsingPasscode, setIsUsingPasscode] = useState(false)

  const hasPasscode = passcodeStatus === PasscodeStatuses.Enabled
  const hasBiometrics = biometricStatus === BiometricStatuses.Enabled

  const flow = (() => {
    if (props.purpose === LocalAuthPurposes.Unlock) {
      return {
        title: t('Welcome Back'),
        passcodeHint: t('Enter your passcode to unlock'),
        biometricHintOf: (method: string) => t('Tap to unlock with {{method}}', { method }),
        authenticateWithPasscode: tryUnlockWithPasscode,
        authenticateWithBiometrics: tryUnlockWithBiometrics,
        // The unlocked store takes the app past the lockscreen; the wallet opens behind it.
        onAuthenticated: openWalletSession,
      }
    }

    const { reason, onConfirmed } = props

    return {
      title: reason,
      passcodeHint: t("Enter your passcode to confirm it's you."),
      biometricHintOf: (method: string) => t('Tap to confirm with {{method}}', { method }),
      authenticateWithPasscode: localAuthStore.confirmWithPasscode,
      authenticateWithBiometrics: () => localAuthStore.confirmWithBiometrics(reason),
      onAuthenticated: onConfirmed,
    }
  })()

  // A forgotten passcode is a way out of the lockscreen only: a confirmation
  // happens in an unlocked app, which the user can simply leave.
  const resetLink = (label: string) =>
    props.purpose === LocalAuthPurposes.Unlock && (
      <Pressable
        onPress={props.onReset}
        accessibilityRole='button'
        className='flex-row items-center justify-center gap-2 py-3'
      >
        <UiLucideIcon as={RotateCcwIcon} className='text-muted' size={18} />
        <UiText variant='button-small' className='text-muted'>
          {label}
        </UiText>
      </Pressable>
    )

  return (
    <View className='grow'>
      {(() => {
        if (isPermanentlyLocked || lockDeadline !== null) {
          return (
            <LockoutStep
              lockDeadline={lockDeadline}
              isPermanentlyLocked={isPermanentlyLocked}
              onLockExpired={checkLockDeadline}
              onReset={props.onReset}
            />
          )
        }

        if (hasBiometrics && (!isUsingPasscode || !hasPasscode)) {
          return (
            <BiometricStep
              title={flow.title}
              hintOf={flow.biometricHintOf}
              authenticate={flow.authenticateWithBiometrics}
              onAuthenticated={flow.onAuthenticated}
              onUsePasscode={hasPasscode ? () => setIsUsingPasscode(true) : undefined}
              footer={resetLink(t('Can’t authenticate? Reset app'))}
            />
          )
        }

        return (
          <PasscodeStep
            title={flow.title}
            hint={flow.passcodeHint}
            authenticate={flow.authenticateWithPasscode}
            onAuthenticated={flow.onAuthenticated}
            biometricKey={
              hasBiometrics && (
                // Back to biometrics: the step remounts and prompts again.
                <Pressable
                  onPress={() => setIsUsingPasscode(false)}
                  accessibilityRole='button'
                  accessibilityLabel={flow.biometricHintOf(biometricLabel)}
                  className='flex-center'
                >
                  <UiLucideIcon as={BiometricIcon} className='text-accent' size={24} />
                </Pressable>
              )
            }
            footer={resetLink(t('Forgot passcode? Reset app'))}
          />
        )
      })()}
    </View>
  )
}
