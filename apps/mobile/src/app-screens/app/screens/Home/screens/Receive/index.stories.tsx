import type { AccountHoldings, AssetId, Holding, ReceiveAddress } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  bitcoinScopeFixture,
  btcAssetIdFixture,
  btcHoldingFixture,
  holdingsFixture,
  lbtcAssetIdFixture,
  lbtcHoldingFixture,
  liquidScopeFixture,
  seedHoldings,
  seedSelection,
  usdtAssetIdFixture,
  usdtHoldingFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { seedLightningUnavailable } from '../fixtures'

export default {} satisfies Meta

const liquidAddressFixture: ReceiveAddress = {
  family: 'liquid',
  address:
    'tlq1qqw8re6enadhd82hk9m445kr78e7rlddcu58vypmk9mqa7e989ph30xe8yktmm2ewph2ftzj5zz8qnppyx2xsvvh5dtvxtlgjf',
  index: 4,
  details: { explicitAddress: 'tex1qkmzf33a6wv0a0m3uqfyl3fqm2wl3hk3s0lhtfr' },
}

const bitcoinAddressFixture: ReceiveAddress = {
  family: 'bitcoin',
  address: 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx',
  index: 2,
  details: {},
}

/** USDt held only on the node: the wallet read the network and holds none. */
const lightningOnlyUsdtFixture: Holding = {
  ...usdtHoldingFixture,
  positions: [
    {
      source: 'lightning',
      amount: '1500000000',
      amounts: {
        inChannels: '1500000000000',
        moving: '0',
        onNode: '0',
        onNodeConfirmed: '0',
        canSend: '1500000000000',
        canReceive: '3500000000000',
      },
      custody: 'service',
      hasChannel: true,
      price: { ratePpm: '10000', worth: '15000000000' },
    },
  ],
  total: '1500000000',
}

const lightningOnlyHoldings: AccountHoldings = {
  ...holdingsFixture,
  assets: [lbtcHoldingFixture, lightningOnlyUsdtFixture, btcHoldingFixture],
}

/** The receive page of `assetId`, on `tab` when given. */
function receiveRoute(assetId: AssetId, tab?: string): Href {
  return { pathname: '/receive', params: tab ? { assetId, tab } : { assetId } }
}

const lbtcRoute = receiveRoute(lbtcAssetIdFixture)
const lbtcLightningRoute = receiveRoute(lbtcAssetIdFixture, 'lightning')

/** The Liquid address and holdings, Lightning not offered. */
function seedLiquid(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningUnavailable(client)
  client.setQueryData(
    walletQueries.receiveAddress(liquidScopeFixture).queryKey,
    liquidAddressFixture,
  )
}

/** The Liquid address and holdings, Lightning on and the node's assets read. */
function seedLiquidWithLightning(client: QueryClient) {
  seedLiquid(client)
  seedLightningOn(client)
}

export const Confidential = appStory({ route: lbtcRoute, cache: seedLiquid })

export const Explicit = appStory({
  route: receiveRoute(lbtcAssetIdFixture, 'explicit'),
  cache: seedLiquid,
})

/** One address and no Lightning: no tabs. */
export const Bitcoin = appStory({
  route: receiveRoute(btcAssetIdFixture),
  cache: client => {
    seedSelection(client)
    seedHoldings(client)
    seedLightningUnavailable(client)
    client.setQueryData(
      walletQueries.receiveAddress(bitcoinScopeFixture).queryKey,
      bitcoinAddressFixture,
    )
  },
})

export const Loading = appStory({
  route: lbtcRoute,
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
  },
})

export const LoadFailed = appStory({
  route: lbtcRoute,
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
    seedQueryError(
      client,
      walletQueries.receiveAddress(liquidScopeFixture),
      new Error('The wallet is locked'),
    )
  },
})

/** Lightning on, the address tab open: a Lightning tab beside the address views. */
export const AddressWithLightning = appStory({ route: lbtcRoute, cache: seedLiquidWithLightning })

export const LightningInvoice = appStory({
  route: lbtcLightningRoute,
  cache: seedLiquidWithLightning,
})

/** An asset only the node holds opens on the invoice. */
export const LightningOnlyAsset = appStory({
  route: receiveRoute(usdtAssetIdFixture),
  cache: client => {
    seedLiquidWithLightning(client)
    seedHoldings(client, lightningOnlyHoldings)
  },
})

/** The node's assets still loading while an issued asset is requested: the form waits for them. */
export const LightningAssetsLoading = appStory({
  route: receiveRoute(usdtAssetIdFixture, 'lightning'),
  cache: client => {
    seedLiquidWithLightning(client)
    client.removeQueries({ queryKey: lightningQueries.assets(liquidScopeFixture).queryKey })
  },
})

export const LightningAssetsLoadFailed = appStory({
  route: lbtcLightningRoute,
  cache: client => {
    seedLiquidWithLightning(client)
    client.removeQueries({ queryKey: lightningQueries.assets(liquidScopeFixture).queryKey })
    seedQueryError(
      client,
      lightningQueries.assets(liquidScopeFixture),
      new Error('Could not reach the Lightning service'),
    )
  },
})

/** Lightning on, the wallet's first sync not landed: no native asset to invoice yet. */
export const LightningBeforeSync = appStory({
  route: lbtcLightningRoute,
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
    seedLightningOn(client)
    client.setQueryData(
      walletQueries.receiveAddress(liquidScopeFixture).queryKey,
      liquidAddressFixture,
    )
  },
})

/** The URL names the Lightning tab, Lightning is off: the first address view shows. */
export const LightningTabWhileOff = appStory({ route: lbtcLightningRoute, cache: seedLiquid })
