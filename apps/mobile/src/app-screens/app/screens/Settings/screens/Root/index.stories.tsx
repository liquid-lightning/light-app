import type { AccountsState } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'

import { BiometricStatuses, localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'
import { passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import {
  accountsFixture,
  seedHoldings,
  seedSelection,
  walletFixture,
} from '@/storybook/fixtures/wallet'

import { offStatusFixture, seedLiquidLightning, severalWalletsAccountsFixture } from '../fixtures'

export default {} satisfies Meta

/** The device's only wallet, imported from a recovery phrase. */
const importedOnlyAccountsFixture: AccountsState = {
  ...accountsFixture,
  wallets: [{ ...walletFixture, imported: true }],
}

const passcodeOnly = () =>
  localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled })

/** One wallet, Lightning off (no display-unit row), the passcode on. */
export const Default = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
  device: passcodeOnly,
})

/** Lightning on a network: the display-unit row, naming the native coin. */
export const LightningOn = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client)
    seedHoldings(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture })
  },
  device: passcodeOnly,
})

/** Two wallets: each wallet's header, the imported one marked. */
export const SeveralWallets = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
  device: passcodeOnly,
})

/** One imported wallet: its accounts are marked imported. */
export const ImportedWallet = appStory({
  route: '/settings',
  cache: client => {
    seedSelection(client, { accounts: importedOnlyAccountsFixture })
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
