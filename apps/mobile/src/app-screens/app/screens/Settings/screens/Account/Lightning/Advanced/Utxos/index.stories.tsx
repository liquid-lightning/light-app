import type { LightningUtxo, UtxoStatus } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { nodeInfoFixture, seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { utxosFixture } from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/utxos',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

const filtered = (filter: UtxoStatus): Href => ({
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/utxos',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id, filter },
})

function seedUtxos(client: QueryClient, utxos: LightningUtxo[]) {
  seedNodeRunning(client)
  client.setQueryData(lightningQueries.node(liquidScopeFixture).queryKey, nodeInfoFixture)
  client.setQueryData(lightningQueries.utxos(liquidScopeFixture).queryKey, utxos)
}

/** No filter: the confirmed outputs, one of them reserved. */
export const Default = appStory({ route, cache: client => seedUtxos(client, utxosFixture) })

export const Unconfirmed = appStory({
  route: filtered('unconfirmed'),
  cache: client => seedUtxos(client, utxosFixture),
})

export const Spent = appStory({
  route: filtered('spent'),
  cache: client => seedUtxos(client, utxosFixture),
})

export const Immature = appStory({
  route: filtered('immature'),
  cache: client => seedUtxos(client, utxosFixture),
})

/** No outputs of the filter's status. */
export const Empty = appStory({ route, cache: client => seedUtxos(client, []) })

export const Loading = appStory({ route, cache: client => seedNodeRunning(client) })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.utxos(liquidScopeFixture),
      new Error('The node is unreachable'),
    )
  },
})
