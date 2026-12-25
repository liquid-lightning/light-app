import type { AccountHoldings, AssetId, LightningInvoice, ReceiveAddress } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningMutations } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import { tokenOn } from '@/storybook/fixtures/token-network-ids'
import { scopeOn, seedTokenNetworks } from '@/storybook/fixtures/token-networks'
import {
  bitcoinScopeFixture,
  btcAssetIdFixture,
  FIXTURE_NOW,
  holdingsFixture,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedMutation, seedQueryError } from '@/storybook/query-cache'

import { seedLightningUnavailable, splitHoldingsFixture, unpaidInvoiceFixture } from '../fixtures'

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

/** The receive page of `assetId`, on the network `via` names when given. */
function receiveRoute(assetId: AssetId, via?: 'address' | 'lightning'): Href {
  return { pathname: '/receive', params: via ? { assetId, via } : { assetId } }
}

/** The Liquid address and holdings, Lightning not offered. */
function seedLiquid(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client, splitHoldingsFixture)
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

/** USDt has no channel yet: Lightning leads to opening one. */
export const InvoiceNoChannel = appStory({
  route: receiveRoute(usdtAssetIdFixture, 'lightning'),
  cache: client => {
    seedLiquidWithLightning(client)
    seedHoldings(client)
  },
})

export const Address = appStory({
  route: receiveRoute(usdtAssetIdFixture, 'address'),
  cache: seedLiquidWithLightning,
})

/** One network: its address at once. */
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

/** No network read yet: the address shows without the asset's name. */
export const NotSynced = appStory({
  route: receiveRoute(lbtcAssetIdFixture),
  cache: client => {
    seedLiquid(client)
    seedHoldings(client, { ...holdingsFixture, assets: null })
  },
})

/** From Home, before its first sync landed: the network's address, whatever comes to it. */
export const UnreadNetwork = appStory({
  route: { pathname: '/receive', params: { chainId: liquidTestnetFixture.id } },
  cache: client => {
    seedLiquid(client)
    seedHoldings(client, { ...holdingsFixture, assets: null })
  },
})

function seedSeveralNetworks(client: QueryClient) {
  seedTokenNetworks(client)
  for (const name of ['Ethereum', 'Arbitrum'] as const) {
    client.setQueryData(walletQueries.receiveAddress(scopeOn(name)).queryKey, liquidAddressFixture)
  }
}

/** On eight networks: the address on the one with the most of it, and the list to pick another. */
export const SeveralNetworks = appStory({
  route: receiveRoute(tokenOn('Ethereum')),
  cache: seedSeveralNetworks,
})

/** An invoice on the network picked, for what its channels have room for. */
export const SeveralNetworksInvoice = appStory({
  route: receiveRoute(tokenOn('Ethereum'), 'lightning'),
  cache: seedSeveralNetworks,
})

/** Lightning is off on the network picked. */
export const SeveralNetworksLightningOff = appStory({
  route: receiveRoute(tokenOn('Arbitrum'), 'lightning'),
  cache: seedSeveralNetworks,
})

export const Loading = appStory({
  route: receiveRoute(usdtAssetIdFixture, 'address'),
  cache: client => {
    seedSelection(client)
    seedHoldings(client)
    seedLightningUnavailable(client)
  },
})

export const LoadFailed = appStory({
  route: receiveRoute(usdtAssetIdFixture, 'address'),
  cache: client => {
    seedSelection(client)
    seedHoldings(client)
    seedLightningUnavailable(client)
    seedQueryError(
      client,
      walletQueries.receiveAddress(liquidScopeFixture),
      new Error('The wallet is locked'),
    )
  },
})

const invoiceFixture: LightningInvoice = {
  ...unpaidInvoiceFixture,
  assetId: usdtAssetIdFixture,
  amount: '1000000000000',
  description: null,
}

/** The holdings once the channel is full: USDt has no room left to receive. */
const fullChannelHoldings: AccountHoldings = {
  ...splitHoldingsFixture,
  assets:
    splitHoldingsFixture.assets?.map(holding => ({
      ...holding,
      positions: holding.positions.map(position =>
        position.source === 'lightning'
          ? { ...position, amounts: { ...position.amounts, canReceive: '0' } }
          : position,
      ),
    })) ?? null,
}

/**
 * The invoice's form; Create invoice settles with `invoice`, and `holdings` land with it: what
 * the payment itself changes must not take the invoice away.
 */
function invoiceStory(invoice: LightningInvoice, holdings = splitHoldingsFixture) {
  return appStory({
    route: receiveRoute(usdtAssetIdFixture, 'lightning'),
    cache: client => {
      seedLiquidWithLightning(client)
      seedMutation(client, lightningMutations.createInvoice(liquidScopeFixture), async () => {
        seedHoldings(client, holdings)

        return invoice
      })
    },
  })
}

export const Invoice = invoiceStory(invoiceFixture)

/** Paid for all the room there was. */
export const InvoicePaid = invoiceStory(
  {
    ...invoiceFixture,
    status: 'paid',
    received: invoiceFixture.amount,
    paidAt: FIXTURE_NOW,
  },
  fullChannelHoldings,
)

export const InvoiceExpired = invoiceStory({ ...invoiceFixture, status: 'expired' })

/** The native asset: any amount, and how long the invoice can be paid. */
export const NativeInvoice = appStory({
  route: receiveRoute(lbtcAssetIdFixture, 'lightning'),
  cache: seedLiquidWithLightning,
})
