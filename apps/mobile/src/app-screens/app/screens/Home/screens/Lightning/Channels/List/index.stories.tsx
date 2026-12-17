import { LightningError, type LightningStatus } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { lightningDisplayUnitStore } from '@/store/modules/lightning-display-unit'
import { appStory } from '@/storybook/app-story'
import { passiveOnStatusFixture, seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  FIXTURE_NOW,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { channelsFixture } from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/channels',
  params: { chainId: liquidTestnetFixture.id },
}

const channelsKey = lightningQueries.channels(liquidScopeFixture).queryKey
const activeStatusKey = lightningQueries.status(liquidScopeFixture, 'active').queryKey

/** The running node with its channels. */
function seedChannels(client: QueryClient) {
  seedSelection(client)
  seedLightningOn(client)
  client.setQueryData(channelsKey, channelsFixture)
}

/** The node seen through the page's gate: `active` is what the node's own read returned. */
function seedNode(client: QueryClient, active: LightningStatus) {
  seedSelection(client)
  seedLightningOn(client, { active })
  client.setQueryData(channelsKey, channelsFixture)
}

export const Default = appStory({ route, cache: seedChannels })

export const AmountsHidden = appStory({
  route,
  cache: seedChannels,
  device: () => hiddenAmountsStore.useStore.setState({ isHidden: true }),
})

export const InBtc = appStory({
  route,
  cache: seedChannels,
  device: () => lightningDisplayUnitStore.useStore.setState({ unit: 'btc' }),
})

export const Empty = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningOn(client)
    client.setQueryData(channelsKey, { open: [], closed: [] })
  },
})

export const Loading = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningOn(client)
  },
})

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningOn(client)
    seedQueryError(
      client,
      lightningQueries.channels(liquidScopeFixture),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})

/** The node's gate while its first active read runs. */
export const NodeConnecting = appStory({
  route,
  cache: client => {
    seedNode(client, passiveOnStatusFixture)
    client.removeQueries({ queryKey: activeStatusKey, exact: true })
  },
})

export const NodeStarting = appStory({
  route,
  cache: client => seedNode(client, { state: 'starting', since: FIXTURE_NOW }),
})

export const NodeWaking = appStory({
  route,
  cache: client => seedNode(client, { state: 'waking', since: FIXTURE_NOW }),
})

export const NodeFailed = appStory({
  route,
  cache: client => seedNode(client, { state: 'failed', code: 'node-failed' }),
})

/** The node's first active read rejected: offline, with a reconnect. */
export const NodeUnreachable = appStory({
  route,
  cache: client => {
    seedNode(client, passiveOnStatusFixture)
    client.removeQueries({ queryKey: activeStatusKey, exact: true })
    seedQueryError(
      client,
      lightningQueries.status(liquidScopeFixture, 'active'),
      new LightningError('transport', 'The service could not be reached'),
    )
  },
})
