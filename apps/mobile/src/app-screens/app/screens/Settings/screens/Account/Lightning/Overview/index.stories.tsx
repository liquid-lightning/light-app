import { LightningError } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import {
  nodeFailedStatusFixture,
  offStatusFixture,
  seedLiquidLightning,
  startingStatusFixture,
  unavailableLightningFixture,
} from '@/app-screens/app/screens/Settings/screens/fixtures'
import { appStory } from '@/storybook/app-story'
import {
  activeOnStatusFixture,
  lightningAssetsFixture,
  passiveOnStatusFixture,
} from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  channelsFixture,
  liquidRegtestFixture,
  liquidRegtestScopeFixture,
  regtestSelectedChainsFixture,
} from '../fixtures'

export default {} satisfies Meta

/** The account's Lightning on `chainId`. */
function lightningRouteOf(chainId: string): Href {
  return {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
    params: { accountGroupId: accountGroupFixture.id, chainId },
  }
}

const lightningRoute = lightningRouteOf(liquidTestnetFixture.id)

/** Offered and off: the custody text and Enable. */
export const Off = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
})

/** The running node and its assets; its channels not read yet. */
function seedRunning(client: QueryClient) {
  seedSelection(client)
  seedLiquidLightning(client, { passive: passiveOnStatusFixture, active: activeOnStatusFixture })
  client.setQueryData(lightningQueries.assets(liquidScopeFixture).queryKey, lightningAssetsFixture)
}

/** Running, its channels grouped by asset (L-BTC and USDt), and Advanced. */
export const Running = appStory({
  route: lightningRoute,
  cache: client => {
    seedRunning(client)
    client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, channelsFixture)
  },
})

export const NoChannels = appStory({
  route: lightningRoute,
  cache: client => {
    seedRunning(client)
    client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, {
      open: [],
      closed: [],
    })
  },
})

export const ChannelsLoading = appStory({ route: lightningRoute, cache: seedRunning })

export const ChannelsLoadFailed = appStory({
  route: lightningRoute,
  cache: client => {
    seedRunning(client)
    seedQueryError(
      client,
      lightningQueries.channels(liquidScopeFixture),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})

/** Enabled, the first active read still running: "Connecting…". */
export const Connecting = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture })
  },
})

export const Starting = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: startingStatusFixture, active: startingStatusFixture })
  },
})

/** The service lost the node: offline, with "Delete and create a new node". */
export const NodeFailed = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, {
      passive: nodeFailedStatusFixture,
      active: nodeFailedStatusFixture,
    })
  },
})

/** The node could not be reached: offline with Reconnect. */
export const Unreachable = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture })
    seedQueryError(
      client,
      lightningQueries.status(liquidScopeFixture, 'active'),
      new Error('Network request failed'),
    )
  },
})

/**
 * Liquid Regtest added and selected on Home, without Lightning: the picker lists every network,
 * and Liquid Testnet's node runs with its channels.
 */
function seedSeveralNetworks(client: QueryClient) {
  seedSelection(client, { chains: regtestSelectedChainsFixture })
  seedLiquidLightning(client, { passive: passiveOnStatusFixture, active: activeOnStatusFixture })
  client.setQueryData(
    lightningQueries.availability(liquidRegtestScopeFixture).queryKey,
    unavailableLightningFixture,
  )
  client.setQueryData(lightningQueries.assets(liquidScopeFixture).queryKey, lightningAssetsFixture)
  client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, channelsFixture)
}

export const SeveralNetworks = appStory({ route: lightningRoute, cache: seedSeveralNetworks })

/** Liquid Regtest picked: no service serves it, so no Enable. */
export const Unavailable = appStory({
  route: lightningRouteOf(liquidRegtestFixture.id),
  cache: seedSeveralNetworks,
})

/** Whether the network offers Lightning still unknown. */
export const Loading = appStory({ route: lightningRoute, cache: seedSelection })

export const LoadFailed = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedQueryError(
      client,
      lightningQueries.availability(liquidScopeFixture),
      new Error('Network request failed'),
    )
  },
})
