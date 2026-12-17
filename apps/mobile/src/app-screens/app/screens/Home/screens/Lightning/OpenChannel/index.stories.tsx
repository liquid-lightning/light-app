import { LightningError, type LightningFeeBalance, type SwapService } from '@repo/wallet-core'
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
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/open-channel',
  params: { chainId: liquidTestnetFixture.id },
}

/** Opened from an issued asset's page: that asset is chosen. */
const usdtRoute: Href = {
  pathname: '/lightning/[chainId]/open-channel',
  params: { chainId: liquidTestnetFixture.id, assetId: usdtAssetIdFixture },
}

const swapServiceFixture: SwapService = {
  nodeId: '02f1a8c87607f415c8f22c00593002775941dea48869ce23096af27b0cfdcc0b69',
  address: 'swap.testnet.lightspear.app:9735',
}

const feeBalanceFixture: LightningFeeBalance = {
  balance: '25000000',
  assetChannelMinimum: '10000000',
}

const balancesKey = lightningQueries.balances(liquidScopeFixture).queryKey
const swapServiceKey = lightningQueries.swapService(liquidScopeFixture).queryKey

/** The running node with its fee balance; the swap service is each story's own. */
function seedNode(client: QueryClient, feeBalance: LightningFeeBalance = feeBalanceFixture) {
  seedSelection(client)
  seedLightningOn(client)
  client.setQueryData(lightningQueries.feeBalance(liquidScopeFixture).queryKey, feeBalance)
}

export const Default = appStory({
  route,
  cache: client => {
    seedNode(client)
    client.setQueryData(swapServiceKey, swapServiceFixture)
  },
})

/** An issued asset whose fee balance covers the channel. */
export const IssuedAsset = appStory({
  route: usdtRoute,
  cache: client => {
    seedNode(client)
    client.setQueryData(swapServiceKey, swapServiceFixture)
  },
})

/** An issued asset whose fee balance is below the channel minimum: Continue stays off. */
export const FeeBalanceShort = appStory({
  route: usdtRoute,
  cache: client => {
    seedNode(client, { balance: '2000000', assetChannelMinimum: '10000000' })
    client.setQueryData(swapServiceKey, swapServiceFixture)
  },
})

/** The server has no swap service configured: no channel can open. */
export const NoSwapService = appStory({
  route,
  cache: client => {
    seedNode(client)
    client.setQueryData(swapServiceKey, null)
  },
})

export const SwapServiceLoading = appStory({ route, cache: client => seedNode(client) })

export const SwapServiceLoadFailed = appStory({
  route,
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.swapService(liquidScopeFixture),
      new LightningError('transport', 'The service could not be reached'),
    )
  },
})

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
