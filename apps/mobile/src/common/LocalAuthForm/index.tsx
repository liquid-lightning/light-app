import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { BiometricStatuses, localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import UiLinkButtonMuted from '@/ui/UiLinkButton/muted'

import { BiometricStep } from './components/BiometricStep'
import { PasscodeStep } from './components/PasscodeStep'
import { PermanentLockStep } from './components/PermanentLockStep'
import { LocalAuthPurposes } from './purposes'

export { LocalAuthPurposes }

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
 * guaranteed. With a passcode, its pad shows and biometrics, when enabled too,
 * prompt over it at once; biometrics alone get a step of their own. A lockout
 * from wrong passcodes outranks both, and a permanent one leaves only the reset.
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

  const hasPasscode = passcodeStatus === PasscodeStatuses.Enabled
  const hasBiometrics = biometricStatus === BiometricStatuses.Enabled

  const flow = (() => {
    if (props.purpose === LocalAuthPurposes.Unlock) {
      return {
        title: t('Welcome back'),
        passcodeHint: t('Enter your passcode to unlock.'),
        biometricHintOf: (method: string) =>
          t('{{method}} opens the wallet on this phone.', { method }),
        biometricActionOf: (method: string) => t('Unlock with {{method}}', { method }),
        authenticateWithPasscode: tryUnlockWithPasscode,
        authenticateWithBiometrics: () => tryUnlockWithBiometrics(t('Unlock your wallet')),
        // The unlocked store takes the app past the lockscreen; the wallet opens behind it.
        onAuthenticated: openWalletSession,
      }
    }

    const { reason, onConfirmed } = props

    return {
      title: reason,
      passcodeHint: t("Enter your passcode to confirm it's you."),
      biometricHintOf: (method: string) => t("Confirm it's you with {{method}}.", { method }),
      biometricActionOf: (method: string) => t('Confirm with {{method}}', { method }),
      authenticateWithPasscode: localAuthStore.confirmWithPasscode,
      authenticateWithBiometrics: () => localAuthStore.confirmWithBiometrics(reason),
      onAuthenticated: onConfirmed,
    }
  })()

  // A forgotten passcode is a way out of the lockscreen only: a confirmation
  // happens in an unlocked app, which the user can simply leave.
  const resetLink = (label: string) =>
    props.purpose === LocalAuthPurposes.Unlock && (
      <UiLinkButtonMuted onPress={props.onReset} className='self-center'>
        {label}
      </UiLinkButtonMuted>
    )

  return (
    <View className='readable-column grow'>
      {(() => {
        if (isPermanentlyLocked) return <PermanentLockStep onReset={props.onReset} />

        if (!hasPasscode) {
          return (
            <BiometricStep
              title={flow.title}
              hintOf={flow.biometricHintOf}
              actionOf={flow.biometricActionOf}
              authenticate={flow.authenticateWithBiometrics}
              onAuthenticated={flow.onAuthenticated}
              footer={resetLink(t("Can't authenticate? Reset app"))}
            />
          )
        }

        return (
          <PasscodeStep
            title={flow.title}
            hint={flow.passcodeHint}
            authenticate={flow.authenticateWithPasscode}
            onAuthenticated={flow.onAuthenticated}
            authenticateWithBiometrics={hasBiometrics ? flow.authenticateWithBiometrics : undefined}
            lockDeadline={lockDeadline}
            onLockExpired={checkLockDeadline}
            footer={resetLink(t('Forgot passcode? Reset app'))}
          />
        )
      })()}
    </View>
  )
}
