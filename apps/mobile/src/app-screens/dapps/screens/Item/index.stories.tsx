import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  mismatchedDappFixture,
  multichainDappFixture,
  seedDappSessions,
  unverifiedDappFixture,
} from '../fixtures'

export default {} satisfies Meta

function seedConnected(client: QueryClient) {
  seedSelection(client)
  seedDappSessions(client)
}

/** A verified dapp on Liquid and Bitcoin: one section per network family. */
export const Default = appStory({
  route: { pathname: '/dapps/[sessionId]', params: { sessionId: multichainDappFixture.sessionId } },
  cache: seedConnected,
})

/** One network family, and a dapp the transport could not verify. */
export const Unverified = appStory({
  route: { pathname: '/dapps/[sessionId]', params: { sessionId: unverifiedDappFixture.sessionId } },
  cache: seedConnected,
})

/** The dapp claims a site other than the one it was opened from. */
export const Mismatched = appStory({
  route: { pathname: '/dapps/[sessionId]', params: { sessionId: mismatchedDappFixture.sessionId } },
  cache: seedConnected,
})

export const Loading = appStory({
  route: { pathname: '/dapps/[sessionId]', params: { sessionId: multichainDappFixture.sessionId } },
  cache: seedSelection,
})

export const LoadFailed = appStory({
  route: { pathname: '/dapps/[sessionId]', params: { sessionId: multichainDappFixture.sessionId } },
  cache: client => {
    seedSelection(client)
    seedQueryError(client, walletQueries.dappSessions(), new Error('The wallet is locked'))
  },
})
