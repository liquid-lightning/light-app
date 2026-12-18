import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import {
  offStatusFixture,
  seedLiquidLightning,
  unavailableLightningFixture,
} from '@/app-screens/app/screens/Settings/screens/fixtures'
import { appStory } from '@/storybook/app-story'
import { accountGroupFixture, liquidScopeFixture, seedSelection } from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { liquidRegtestScopeFixture, regtestSelectedChainsFixture } from '../fixtures'

export default {} satisfies Meta

const lightningRoute: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning',
  params: { accountGroupId: accountGroupFixture.id },
}

/** Liquid Regtest selected on Home offers no Lightning: the page opens on Liquid Testnet. */
export const SelectedNetworkWithout = appStory({
  route: lightningRoute,
  cache: client => {
    seedSelection(client, { chains: regtestSelectedChainsFixture })
    seedLiquidLightning(client, { passive: offStatusFixture })
    client.setQueryData(
      lightningQueries.availability(liquidRegtestScopeFixture).queryKey,
      unavailableLightningFixture,
    )
  },
})

/** Whether the selected Liquid network offers Lightning still unknown. */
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
