import type { LightningNodeInfo } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { appStory } from '@/storybook/app-story'
import {
  nodeHistoryFixture,
  nodeInfoFixture,
  seedNodeHistory,
  seedNodeRunning,
} from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { utxosFixture } from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

function seedNode(client: QueryClient, node: LightningNodeInfo = nodeInfoFixture) {
  seedNodeRunning(client)
  seedNodeHistory(client, nodeHistoryFixture)
  client.setQueryData(lightningQueries.node(liquidScopeFixture).queryKey, node)
  client.setQueryData(lightningQueries.utxos(liquidScopeFixture).queryKey, utxosFixture)
}

/** What the node is, what can be done with it, what it holds, what moved there. */
export const Default = appStory({ route, cache: client => seedNode(client) })

/** A node without an alias goes by its ID. */
export const NoAlias = appStory({
  route,
  cache: client => seedNode(client, { ...nodeInfoFixture, alias: null }),
})

export const AmountsHidden = appStory({
  route,
  cache: client => seedNode(client),
  device: () => hiddenAmountsStore.useStore.setState({ isHidden: true }),
})

/** A new node: nothing on it, nothing moved. */
export const Empty = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedNodeHistory(client, [])
    client.setQueryData(lightningQueries.utxos(liquidScopeFixture).queryKey, [])
  },
})

/** The node answered, its outputs and transactions didn't: each card says so. */
export const CardsFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    client.setQueryData(lightningQueries.node(liquidScopeFixture).queryKey, nodeInfoFixture)
    seedQueryError(client, lightningQueries.utxos(liquidScopeFixture), new Error('Timed out'))
    seedQueryError(client, lightningQueries.nodeHistory(liquidScopeFixture), new Error('Timed out'))
  },
})

export const Loading = appStory({ route, cache: client => seedNodeRunning(client) })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.node(liquidScopeFixture),
      new Error('The node is unreachable'),
    )
  },
})
