import type { Meta } from '@storybook/react-native'
import { AuthenticationType } from 'expo-local-authentication'

import { BiometricStatuses, localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'
import { passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import {
  seedHoldings,
  seedSelection,
  severalWalletsAccountsFixture,
} from '@/storybook/fixtures/wallet'

import { offStatusFixture, seedLiquidLightning } from '../fixtures'

export default {} satisfies Meta

const passcodeOnly = () =>
  localAuthStore.useLocalAuthStore.setState({
    passcodeStatus: PasscodeStatuses.Enabled,
    biometricStatus: BiometricStatuses.NotEnrolled,
    biometricAuthTypes: [AuthenticationType.FACIAL_RECOGNITION],
  })

/** Nothing set up on the account; the passcode on, no biometrics on the phone. */
export const Default = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
  device: passcodeOnly,
})

/** Lightning on, and the display unit naming the native coins. */
export const LightningOn = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedHoldings(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture })
  },
  device: passcodeOnly,
})

/** Two recovery phrases: the page shows only how many accounts there are. */
export const SeveralWallets = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
  device: passcodeOnly,
})

export const PasscodeAndBiometrics = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Enabled,
      biometricStatus: BiometricStatuses.Enabled,
      biometricAuthTypes: [AuthenticationType.FACIAL_RECOGNITION],
    }),
})

export const BiometricsOnly = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
  device: () =>
    localAuthStore.useLocalAuthStore.setState({
      passcodeStatus: PasscodeStatuses.Disabled,
      biometricStatus: BiometricStatuses.Enabled,
      biometricAuthTypes: [AuthenticationType.FACIAL_RECOGNITION],
    }),
})

/** No local auth method on: "Not configured". */
export const AuthNotConfigured = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
})
