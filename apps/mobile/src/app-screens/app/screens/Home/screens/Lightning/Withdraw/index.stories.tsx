import { LightningError, type LightningFeeBalance } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { lightningBalancesFixture, seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/withdraw',
  params: { chainId: liquidTestnetFixture.id },
}

/** Opened from an issued asset's page: that asset is chosen. */
const usdtRoute: Href = {
  pathname: '/lightning/[chainId]/withdraw',
  params: { chainId: liquidTestnetFixture.id, assetId: usdtAssetIdFixture },
}

const balancesKey = lightningQueries.balances(liquidScopeFixture).queryKey

function seedNode(client: QueryClient, balance = '25000000') {
  const feeBalance: LightningFeeBalance = { balance, assetChannelMinimum: '10000000' }

  seedSelection(client)
  seedLightningOn(client)
  client.setQueryData(lightningQueries.feeBalance(liquidScopeFixture).queryKey, feeBalance)
}

export const Default = appStory({ route, cache: client => seedNode(client) })

/** Everything is in channels: the node holds nothing on chain to withdraw. */
export const NothingOnNode = appStory({
  route,
  cache: client => {
    seedNode(client)
    client.setQueryData(balancesKey, {
      ...lightningBalancesFixture,
      assets: lightningBalancesFixture.assets.map(balance => ({
        ...balance,
        onNode: '0',
        onNodeConfirmed: '0',
      })),
    })
  },
})

/** An issued asset: its fee balance pays the send. */
export const IssuedAsset = appStory({ route: usdtRoute, cache: client => seedNode(client) })

/** An issued asset with an empty fee balance: the page asks for a top-up. */
export const NoFeeBalance = appStory({ route: usdtRoute, cache: client => seedNode(client, '0') })

export const Loading = appStory({
  route,
  cache: client => {
    seedNode(client)
    client.removeQueries({ queryKey: balancesKey, exact: true })
  },
})

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNode(client)
    client.removeQueries({ queryKey: balancesKey, exact: true })
    seedQueryError(
      client,
      lightningQueries.balances(liquidScopeFixture),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})
