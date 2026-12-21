import type { Meta } from '@storybook/react-native'
import { AuthenticationType } from 'expo-local-authentication'
import { useState } from 'react'

import ResetAppSheet from '@/common/ResetAppSheet'
import { storePasscode } from '@/core/local-auth/passcode'
import { BiometricStatuses, localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

// A fresh install starts locked: enabling a method is what sends it to the lockscreen.

/** The passcode is 1234: any other entry is a wrong one. */
export const Passcode = appStory({
  route: '/lockscreen',
  device: () => {
    void storePasscode('1234')
    localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled })
  },
})

/** Wrong passcodes entered: the tries left show under the wells. */
export const PasscodeAttemptsLeft = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      attemptsLeft: 2,
    }),
})

/** Face ID with a passcode: the prompt opens over the pad, and the Face ID key opens it again. */
export const Biometrics = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      biometricStatus: BiometricStatuses.Enabled,
      biometricAuthTypes: [AuthenticationType.FACIAL_RECOGNITION],
    }),
})

/** Biometrics are the only method: one pressed key where the pad would be, no passcode to switch to. */
export const BiometricsOnly = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      biometricStatus: BiometricStatuses.Enabled,
      biometricAuthTypes: [AuthenticationType.FINGERPRINT],
    }),
})

/** A cycle of wrong passcodes ran out: a minute to wait, counted down where the wells were. */
export const Lockout = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      attemptsLeft: 0,
      failedAttempts: 1,
      lockDeadline: Date.now() + 60_000,
    }),
})

/** The sheet "Forgot passcode? Reset app" opens: the reset waits for RESET to be typed. */
export const ResetApp = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled }),
  overlay: <OpenResetAppSheet />,
})

function OpenResetAppSheet() {
  const [isOpen, setIsOpen] = useState(true)

  return <ResetAppSheet isOpen={isOpen} onOpenChange={setIsOpen} />
}

/** Every cycle ran out: the way back through the recovery phrase, and the reset as its first step. */
export const PermanentlyLocked = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      attemptsLeft: 0,
      failedAttempts: 4,
      isPermanentlyLocked: true,
    }),
})
