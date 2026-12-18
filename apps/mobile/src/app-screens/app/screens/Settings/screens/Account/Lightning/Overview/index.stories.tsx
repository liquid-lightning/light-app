import { type LightningAvailability, LightningError } from '@repo/wallet-core'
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
  bitcoinScopeFixture,
  liquidScopeFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { channelsFixture } from '../fixtures'

export default {} satisfies Meta

const lightningRoute: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning',
  params: { accountGroupId: accountGroupFixture.id },
}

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

/** Both networks offer Lightning: one section per network. */
export const SeveralNetworks = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture, active: activeOnStatusFixture })
    client.setQueryData(lightningQueries.availability(bitcoinScopeFixture).queryKey, {
      available: true,
      isTestNetwork: true,
    } satisfies LightningAvailability)
    client.setQueryData(
      lightningQueries.status(bitcoinScopeFixture, 'passive').queryKey,
      offStatusFixture,
    )
  },
})

export const Unavailable = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    for (const scope of [liquidScopeFixture, bitcoinScopeFixture]) {
      client.setQueryData(
        lightningQueries.availability(scope).queryKey,
        unavailableLightningFixture,
      )
    }
  },
})

/** Whether a network offers Lightning still unknown. */
export const Loading = appStory({ route: lightningRoute, cache: seedSelection })

export const LoadFailed = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    for (const scope of [liquidScopeFixture, bitcoinScopeFixture]) {
      seedQueryError(
        client,
        lightningQueries.availability(scope),
        new Error('Network request failed'),
      )
    }
  },
})
