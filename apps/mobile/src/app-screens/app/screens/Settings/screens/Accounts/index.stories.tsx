import type { AccountsState } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import { accountsFixture, seedSelection } from '@/storybook/fixtures/wallet'

import {
  connectedDappsFixture,
  importedAccountGroupFixture,
  importedWalletFixture,
  manyAccountsFixture,
  seedLiquidLightning,
  severalWalletsAccountsFixture,
} from '../fixtures'

export default {} satisfies Meta

function seedAccounts(client: QueryClient, accounts: AccountsState) {
  seedSelection(client, { accounts })
  seedLiquidLightning(client, { passive: passiveOnStatusFixture })
  client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
}

/** One phrase: nothing to fold. */
export const Default = appStory({
  route: '/settings/accounts',
  cache: client => seedAccounts(client, accountsFixture),
})

/** The only phrase left is an imported one: its card says so. */
export const OnlyImportedPhrase = appStory({
  route: '/settings/accounts',
  cache: client =>
    seedAccounts(client, {
      accountGroups: [importedAccountGroupFixture],
      selectedAccountGroupId: importedAccountGroupFixture.id,
      wallets: [importedWalletFixture],
    }),
})

/** Two phrases: the current account's is open. */
export const SeveralPhrases = appStory({
  route: '/settings/accounts',
  cache: client => seedAccounts(client, severalWalletsAccountsFixture),
})

export const FivePhrases = appStory({
  route: '/settings/accounts',
  cache: client => seedAccounts(client, manyAccountsFixture),
})
