import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import {
  confirmedUtxoFixture,
  nodeHistoryFixture,
  seedNodeHistory,
  seedNodeRunning,
  unconfirmedUtxoFixture,
} from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

const unconfirmedTxid = unconfirmedUtxoFixture.txid
const receivedTxid = confirmedUtxoFixture.txid

function seedHistory(client: QueryClient, history = nodeHistoryFixture) {
  seedNodeRunning(client)
  seedNodeHistory(client, history)
}

export const Default = appStory({ route, cache: client => seedHistory(client) })

/** A confirmed transaction's details open, from its `txid`. */
export const TransactionOpen = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
    params: {
      accountGroupId: accountGroupFixture.id,
      chainId: liquidTestnetFixture.id,
      txid: receivedTxid,
    },
  },
  cache: client => seedHistory(client),
})

/** An unconfirmed transaction's details open. */
export const UnconfirmedOpen = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
    params: {
      accountGroupId: accountGroupFixture.id,
      chainId: liquidTestnetFixture.id,
      txid: unconfirmedTxid,
    },
  },
  cache: client => seedHistory(client),
})

export const Empty = appStory({ route, cache: client => seedHistory(client, []) })

export const Loading = appStory({ route, cache: client => seedNodeRunning(client) })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.nodeHistory(liquidScopeFixture),
      new Error('The node is unreachable'),
    )
  },
})
