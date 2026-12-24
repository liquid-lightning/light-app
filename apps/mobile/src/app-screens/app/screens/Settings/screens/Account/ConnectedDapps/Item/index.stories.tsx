import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  seedSelection,
  manyAccountsFixture,
  severalWalletsAccountsFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  connectedDappsFixture,
  liquidDappFixture,
  mismatchedDappFixture,
  multichainDappFixture,
} from '../../../fixtures'

export default {} satisfies Meta

const itemRoute = (sessionId: string): Href => ({
  pathname: '/settings/account/[accountGroupId]/connected-dapps/[sessionId]',
  params: { accountGroupId: accountGroupFixture.id, sessionId },
})

/** One family, a verified dapp. */
export const Default = appStory({
  route: itemRoute(liquidDappFixture.sessionId),
  cache: client => {
    seedSelection(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
  },
})

/** Two families, each under its heading, and two of the device's accounts; the origin unverified. */
export const SeveralFamilies = appStory({
  route: itemRoute(multichainDappFixture.sessionId),
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
  },
})

/** More accounts than the sheet that chooses among them has room for. */
export const ManyAccounts = appStory({
  route: itemRoute(multichainDappFixture.sessionId),
  cache: client => {
    seedSelection(client, { accounts: manyAccountsFixture })
    client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
  },
})

/** Not the site it claims to be. */
export const Mismatched = appStory({
  route: itemRoute(mismatchedDappFixture.sessionId),
  cache: client => {
    seedSelection(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
  },
})

export const Loading = appStory({
  route: itemRoute(liquidDappFixture.sessionId),
  cache: seedSelection,
})

export const LoadFailed = appStory({
  route: itemRoute(liquidDappFixture.sessionId),
  cache: client => {
    seedSelection(client)
    seedQueryError(client, walletQueries.dappSessions(), new Error('The wallet is locked'))
  },
})
