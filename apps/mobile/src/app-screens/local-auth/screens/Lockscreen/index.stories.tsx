import type { Meta } from '@storybook/react-native'
import { AuthenticationType } from 'expo-local-authentication'

import { BiometricStatuses, localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

// A fresh install starts locked: enabling a method is what sends it to the lockscreen.

export const Passcode = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled }),
})

/** Wrong passcodes entered: the attempts left show under the dots. */
export const PasscodeAttemptsLeft = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      attemptsLeft: 2,
    }),
})

/** Face ID with a passcode to fall back on; the prompt, dismissed, offers both again. */
export const Biometrics = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      biometricStatus: BiometricStatuses.Enabled,
      biometricAuthTypes: [AuthenticationType.FACIAL_RECOGNITION],
    }),
})

/** Biometrics are the only method: no passcode to switch to. */
export const BiometricsOnly = appStory({
  route: '/lockscreen',
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      biometricStatus: BiometricStatuses.Enabled,
      biometricAuthTypes: [AuthenticationType.FINGERPRINT],
    }),
})

/** A cycle of wrong passcodes ran out: a minute to wait. */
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

/** Every cycle ran out: only the reset is left. */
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
