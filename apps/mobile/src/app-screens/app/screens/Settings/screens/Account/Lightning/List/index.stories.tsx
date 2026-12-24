import type { LightningStatus } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import {
  offStatusFixture,
  seedLiquidLightning,
  seedNetworkLightning,
} from '@/app-screens/app/screens/Settings/screens/fixtures'
import { appStory } from '@/storybook/app-story'
import { passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  bitcoinScopeFixture,
  liquidScopeFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  allLiquidChainsFixture,
  liquidMainnetScopeFixture,
  liquidRegtestScopeFixture,
} from '../../fixtures'

export default {} satisfies Meta

const lightningRoute: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning',
  params: { accountGroupId: accountGroupFixture.id },
}

/** The account's Lightning on Liquid, its testnet and a regtest; `null` for no service there. */
function networksStory(states: Record<'main' | 'test' | 'regtest', LightningStatus | null>) {
  return appStory({
    route: lightningRoute,
    cache: client => {
      seedSelection(client, { chains: allLiquidChainsFixture })
      seedNetworkLightning(client, bitcoinScopeFixture, null)
      seedNetworkLightning(client, liquidMainnetScopeFixture, states.main)
      seedNetworkLightning(client, liquidScopeFixture, states.test)
      seedNetworkLightning(client, liquidRegtestScopeFixture, states.regtest)
    },
  })
}

/** On in one network, off in another; the third offers none and is left out. */
export const Default = networksStory({
  main: passiveOnStatusFixture,
  test: offStatusFixture,
  regtest: null,
})

/** Each node in a state of its own. */
export const SeveralOn = networksStory({
  main: passiveOnStatusFixture,
  test: { state: 'asleep', custody: 'service' },
  regtest: { state: 'failed', code: 'unreachable' },
})

/** One network with Lightning, off. */
export const OneNetwork = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
})

/** Whether the networks offer Lightning still unknown. */
export const Loading = appStory({ route: lightningRoute, cache: seedSelection })

export const LoadFailed = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client)
    seedNetworkLightning(client, bitcoinScopeFixture, null)
    seedQueryError(
      client,
      lightningQueries.availability(liquidScopeFixture),
      new Error('Network request failed'),
    )
  },
})
