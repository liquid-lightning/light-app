import { LightningError, type LightningFeeBalance } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/fee-balance',
  params: { chainId: liquidTestnetFixture.id },
}

const balancesKey = lightningQueries.balances(liquidScopeFixture).queryKey

function seedFeeBalance(client: QueryClient, feeBalance: LightningFeeBalance) {
  seedSelection(client)
  seedLightningOn(client)
  client.setQueryData(lightningQueries.feeBalance(liquidScopeFixture).queryKey, feeBalance)
}

export const Default = appStory({
  route,
  cache: client => seedFeeBalance(client, { balance: '25000000', assetChannelMinimum: '50000000' }),
})

/** Nothing in the fee balance: issued-asset sends wait for a top-up. */
export const Empty = appStory({
  route,
  cache: client => seedFeeBalance(client, { balance: '0', assetChannelMinimum: '50000000' }),
})

export const Loading = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningOn(client)
    client.removeQueries({ queryKey: balancesKey, exact: true })
  },
})

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningOn(client)
    client.removeQueries({ queryKey: balancesKey, exact: true })
    seedQueryError(
      client,
      lightningQueries.balances(liquidScopeFixture),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})
