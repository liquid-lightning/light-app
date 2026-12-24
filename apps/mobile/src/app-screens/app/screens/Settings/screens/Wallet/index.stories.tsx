import type { AccountGroupId, LightningStatus } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'

import { storePasscode } from '@/core/local-auth/passcode'
import { localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  bitcoinScopeFixture,
  importedAccountGroupFixture,
  importedWalletFixture,
  liquidScopeFixture,
  secondAccountGroupFixture,
  seedSelection,
  severalWalletsAccountsFixture,
  walletFixture,
} from '@/storybook/fixtures/wallet'

import { seedNetworkLightning } from '../fixtures'

export default {} satisfies Meta

/** The device's only wallet. */
export const Default = appStory({
  route: { pathname: '/settings/wallet/[walletId]', params: { walletId: walletFixture.id } },
  cache: seedSelection,
})

/** With the passcode 1234: Show phrase asks for it in the Confirm sheet. */
export const WithPasscode = appStory({
  route: { pathname: '/settings/wallet/[walletId]', params: { walletId: walletFixture.id } },
  cache: seedSelection,
  device: () => {
    void storePasscode('1234')
    localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled })
  },
})

/** One phrase of several: titled by its number, removed on its own. */
export const OneOfSeveral = appStory({
  route: {
    pathname: '/settings/wallet/[walletId]',
    params: { walletId: importedWalletFixture.id },
  },
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    seedPhraseLightning(client, importedAccountGroupFixture.id, null)
  },
})

/** Its two accounts are named before they go, and the one with Lightning on. */
export const OneOfSeveralWithLightning = appStory({
  route: { pathname: '/settings/wallet/[walletId]', params: { walletId: walletFixture.id } },
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    seedPhraseLightning(client, accountGroupFixture.id, {
      state: 'on',
      custody: 'service',
      readiness: null,
      assets: [],
    })
    seedPhraseLightning(client, secondAccountGroupFixture.id, null)
  },
})

/** Lightning of one account on the networks shown: on Liquid as `passive` says, never on Bitcoin. */
function seedPhraseLightning(
  client: QueryClient,
  accountGroupId: AccountGroupId,
  passive: LightningStatus | null,
) {
  seedNetworkLightning(client, { ...liquidScopeFixture, accountGroupId }, passive)
  seedNetworkLightning(client, { ...bitcoinScopeFixture, accountGroupId }, null)
}
