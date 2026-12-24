import type { LightningStatus } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import {
  nodeFailedStatusFixture,
  seedLiquidLightning,
  startingStatusFixture,
} from '@/app-screens/app/screens/Settings/screens/fixtures'
import { appStory } from '@/storybook/app-story'
import { activeOnStatusFixture, passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  FIXTURE_NOW,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const lightningRoute: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

const idleStatusFixture: LightningStatus = { state: 'asleep', custody: 'service' }

const wakingStatusFixture: LightningStatus = { state: 'waking', since: FIXTURE_NOW - 5_000 }

export const Running = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture, active: activeOnStatusFixture })
  },
})

export const Idle = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: idleStatusFixture, active: idleStatusFixture })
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

export const Waking = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: wakingStatusFixture, active: wakingStatusFixture })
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
