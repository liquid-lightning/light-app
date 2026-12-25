import { type ActivityPage, LIGHTNING_LABEL_ORIGIN } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import {
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  seedHoldings,
  seedSelection,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'

import {
  lbtcHeldTransactionsFixture,
  lbtcUnconfirmedPageFixture,
  seedLightningUnavailable,
  seedWalletActivity,
} from '../fixtures'

export default {} satisfies Meta

const nowS = FIXTURE_NOW / 1000

const sentTxid = '0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b'
const swapTxid = '1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c'
const topUpTxid = '2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d'

/** The L-BTC feed: a pending receive, the scanned ones, a plain send, a swap and a top-up. */
const pageFixture: ActivityPage = {
  items: [
    ...lbtcUnconfirmedPageFixture.items,
    {
      changes: [{ amount: '-80000', assetId: lbtcAssetIdFixture }],
      fee: '31',
      timestamp: nowS - 8 * 86_400,
      txid: sentTxid,
    },
    {
      changes: [
        { amount: '-50000', assetId: lbtcAssetIdFixture },
        { amount: '48500000', assetId: usdtAssetIdFixture },
      ],
      fee: '42',
      timestamp: nowS - 9 * 86_400,
      txid: swapTxid,
    },
    {
      changes: [{ amount: '-200000', assetId: lbtcAssetIdFixture }],
      fee: '28',
      label: { action: 'top-up', origin: LIGHTNING_LABEL_ORIGIN },
      timestamp: nowS - 10 * 86_400,
      txid: topUpTxid,
    },
  ],
  isScanned: true,
  nextCursor: null,
}

const routeOf = (txid: string): Href => ({
  pathname: '/transaction',
  params: { assetId: lbtcAssetIdFixture, txid },
})

/** The L-BTC account with its activity and one transaction a dapp holds, Lightning not offered. */
function seedTransactions(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningUnavailable(client)
  seedWalletActivity(client, { page: pageFixture })
  client.setQueryData(
    walletQueries.heldTransactions(liquidScopeFixture).queryKey,
    lbtcHeldTransactionsFixture,
  )
}

/** A confirmed L-BTC receive: its fee is the sender's. */
export const ReceivedConfirmed = appStory({
  route: routeOf(lbtcUnconfirmedPageFixture.items[1].txid),
  cache: seedTransactions,
})

/** A plain L-BTC send with the network fee it paid. */
export const SentWithFee = appStory({ route: routeOf(sentTxid), cache: seedTransactions })

/** A scanned receive not confirmed yet. */
export const Pending = appStory({
  route: routeOf(lbtcUnconfirmedPageFixture.items[0].txid),
  cache: seedTransactions,
})

/** L-BTC swapped for USDt: the other asset's change among the facts. */
export const MultiAssetSwap = appStory({ route: routeOf(swapTxid), cache: seedTransactions })

/** L-BTC moved from the wallet into Lightning: a top-up. */
export const LightningMove = appStory({ route: routeOf(topUpTxid), cache: seedTransactions })

/** A swap a dapp signed and did not send: what it locks, and "Release coins". */
export const HeldSignedNotSent = appStory({
  route: routeOf(lbtcHeldTransactionsFixture[0].txid),
  cache: seedTransactions,
})

/** A txid the asset's activity does not list (a stale link). */
export const NotFound = appStory({
  route: routeOf('ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'),
  cache: seedTransactions,
})

/** The activity still reading: the page's skeleton. */
export const Loading = appStory({
  route: routeOf(sentTxid),
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
  },
})
