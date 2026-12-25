import type {
  AssetId,
  Holding,
  LightningChannels,
  LightningOperation,
  LightningStatus,
} from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { type AssetChoice, assetChoicesStore } from '@/store/modules/asset-choices'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { appStory } from '@/storybook/app-story'
import {
  activeOnStatusFixture,
  nodeHistoryFixture,
  seedLightningOn,
  seedNodeHistory,
} from '@/storybook/fixtures/lightning'
import { tokenOn } from '@/storybook/fixtures/token-network-ids'
import { seedTokenNetworks } from '@/storybook/fixtures/token-networks'
import {
  bitcoinScopeFixture,
  btcAssetIdFixture,
  FIXTURE_NOW,
  holdingsFixture,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  listedHoldingFixture,
  sameTickerHoldingFixture,
  seedHoldings,
  seedSelection,
  spentHoldingFixture,
  unlistedHoldingFixture,
  usdtAssetIdFixture,
  usdtHoldingFixture,
  withOtherTokensFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  closingLbtcChannelsFixture,
  closingOperationFixture,
  emptyActivityPageFixture,
  unscannedActivityPageFixture,
  lbtcHeldTransactionsFixture,
  lbtcNodeReviewFixture,
  lbtcPendingTransfersFixture,
  lbtcUnconfirmedPageFixture,
  lightningChannelsFixture,
  noLbtcChannelFixture,
  nodeTransactionPageFixture,
  openingOperationFixture,
  operationsActivityPageFixture,
  seedLightningUnavailable,
  seedMergedActivity,
  seedNodeReview,
  seedWalletActivity,
  stoppedOperationFixture,
  unpaidInvoiceFixture,
  unresolvedBolt12PageFixture,
  usdtNodeReviewFixture,
  withLbtcChannel,
} from '../fixtures'

export default {} satisfies Meta

const routeOf = (assetId: AssetId, tab?: 'lightning'): Href => ({
  pathname: '/asset',
  params: tab === undefined ? { assetId } : { assetId, tab },
})

const route = routeOf(lbtcAssetIdFixture)

/** The account and its holdings, no transaction held for a dapp, Lightning not offered. */
function seedAsset(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningUnavailable(client)
  client.setQueryData(walletQueries.heldTransactions(liquidScopeFixture).queryKey, [])
  client.setQueryData(walletQueries.heldTransactions(bitcoinScopeFixture).queryKey, [])
}

/**
 * Lightning on for Liquid, the node in `active` state (running by default) with `channels` (a
 * channel in each asset by default): L-BTC's total splits.
 */
function seedLightningNode(
  client: QueryClient,
  active: LightningStatus = activeOnStatusFixture,
  channels: LightningChannels = lightningChannelsFixture,
  operations: LightningOperation[] = [],
) {
  seedAsset(client)
  seedLightningOn(client, { active, operations })
  client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, channels)
  client.setQueryData(lightningQueries.invoices(liquidScopeFixture).queryKey, [
    unpaidInvoiceFixture,
  ])
  seedNodeReview(client, lbtcNodeReviewFixture)
  seedNodeReview(client, usdtNodeReviewFixture)
}

/** The Lightning tab of L-BTC with the node in `active` state and `channels`. */
const lightningTabOf = (
  active: LightningStatus,
  channels = lightningChannelsFixture,
  operations: LightningOperation[] = [],
) =>
  appStory({
    route: routeOf(lbtcAssetIdFixture, 'lightning'),
    cache: client => {
      seedLightningNode(client, active, channels, operations)
      seedMergedActivity(client)
    },
  })

/** Lightning on, and the L-BTC feed with the node's payments and invoices merged in. */
function seedLightning(client: QueryClient) {
  seedLightningNode(client)
  seedMergedActivity(client)
}

/**
 * L-BTC on Liquid Testnet without Lightning: native, the dashed test network; its activity as
 * the page, no tabs.
 */
export const Default = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client)
  },
})

/** Lightning on: the total splits between the wallet, the node and Lightning, and its tab. */
export const WithLightning = appStory({ route, cache: seedLightning })

/** The Lightning tab with one active channel: what is yours to pay, the room to be paid. */
export const LightningTab = appStory({
  route: routeOf(lbtcAssetIdFixture, 'lightning'),
  cache: seedLightning,
})

/** No L-BTC channel: the way to open one. */
export const LightningTabNoChannel = lightningTabOf(activeOnStatusFixture, noLbtcChannelFixture)

/** The channel opens: what it will send, the wait. */
export const LightningTabOpening = lightningTabOf(
  activeOnStatusFixture,
  withLbtcChannel({ state: 'opening' }),
)

/** The channel's peer is offline. */
export const LightningTabPeerOffline = lightningTabOf(
  activeOnStatusFixture,
  withLbtcChannel({ peerConnected: false }),
)

/** A working channel, one whose money is on its way to the node, one on its way to the wallet. */
export const LightningTabOperations = lightningTabOf(
  activeOnStatusFixture,
  closingLbtcChannelsFixture,
  [openingOperationFixture, closingOperationFixture],
)

/** An opening that stopped: its row says what failed. */
export const LightningTabStopped = lightningTabOf(activeOnStatusFixture, noLbtcChannelFixture, [
  stoppedOperationFixture,
])

/** The channels opened and closed, each one row in the activity. */
export const OperationsActivity = appStory({
  route,
  cache: client => {
    seedLightningNode(client)
    seedMergedActivity(client, operationsActivityPageFixture)
  },
})

/** Coins that came to the node's own address; a press opens the transaction. */
export const NodeTransaction = appStory({
  route,
  cache: client => {
    seedLightningNode(client)
    seedMergedActivity(client, nodeTransactionPageFixture)
    seedNodeHistory(client, nodeHistoryFixture)
  },
})

/** An offer paid whose outcome is unknown, waiting under "Pending"; a press offers to clear it. */
export const UnresolvedOffer = appStory({
  route,
  cache: client => {
    seedLightningNode(client)
    seedMergedActivity(client, unresolvedBolt12PageFixture)
  },
})

/** Lightning offered and not turned on: its card over the activity, no tabs. */
export const LightningOff = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedLightningOn(client, { passive: { state: 'off' } })
    seedWalletActivity(client)
  },
})

/** The node starts: its wait instead of the channel. */
export const LightningTabNodeStarting = lightningTabOf({ state: 'starting', since: Date.now() })

/** The node failed: can't reach Lightning, with Reconnect, the last channels dimmed. */
export const LightningTabNodeFailed = lightningTabOf({ state: 'failed', code: 'unreachable' })

/** USDt with 15 in its opening channel (the channels fixture's USDt channel). */
const usdtWithLightningFixture = {
  ...usdtHoldingFixture,
  positions: [
    ...usdtHoldingFixture.positions,
    {
      source: 'lightning' as const,
      amount: '2000000000',
      amounts: {
        inChannels: '1500000000000',
        moving: '0',
        onNode: '500000000000',
        onNodeConfirmed: '500000000000',
        canSend: '0',
        canReceive: '0',
      },
      custody: 'service' as const,
      hasChannel: true,
      price: null,
    },
  ],
  total: '4500000000',
  actions: [...usdtHoldingFixture.actions, 'withdraw' as const],
}

/** USDt's Lightning: its channel opening. */
export const LightningTabIssuedAsset = appStory({
  route: routeOf(usdtAssetIdFixture, 'lightning'),
  cache: client => {
    seedLightningNode(client)
    seedHoldings(client, {
      ...holdingsFixture,
      assets:
        holdingsFixture.assets?.map(holding =>
          holding.assetId === usdtAssetIdFixture ? usdtWithLightningFixture : holding,
        ) ?? null,
    })
  },
})

/** An issued asset on the app's own list: Verified, its issuer's domain; always on Home. */
export const VerifiedAsset = appStory({
  route: routeOf(usdtAssetIdFixture),
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, { assetId: usdtAssetIdFixture, page: emptyActivityPageFixture })
  },
})

/** All of it sent: its page stays for its history. */
export const SpentAsset = appStory({
  route: routeOf(usdtAssetIdFixture),
  cache: client => {
    seedAsset(client)
    seedHoldings(client, {
      ...holdingsFixture,
      assets:
        holdingsFixture.assets?.map(holding =>
          holding.assetId === usdtAssetIdFixture ? spentHoldingFixture : holding,
        ) ?? null,
    })
    seedWalletActivity(client, {
      assetId: usdtAssetIdFixture,
      page: {
        items: [
          {
            changes: [{ amount: '-2500000000', assetId: usdtAssetIdFixture }],
            fee: '26',
            timestamp: FIXTURE_NOW / 1000 - 3600,
            txid: 'a7c3f1e9b5d2846f0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f6071',
          },
          {
            changes: [{ amount: '2500000000', assetId: usdtAssetIdFixture }],
            fee: '0',
            timestamp: FIXTURE_NOW / 1000 - 3 * 86_400,
            txid: 'b8d4a2fac6e3957a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f607182',
          },
        ],
        isScanned: true,
        nextCursor: null,
      },
    })
  },
})

/** A token anyone could have sent, with where to show it. */
const otherToken = ({ assetId }: Holding, choice?: AssetChoice) =>
  appStory({
    route: routeOf(assetId),
    cache: client => {
      seedAsset(client)
      seedHoldings(client, withOtherTokensFixture)
      seedWalletActivity(client, { assetId, page: emptyActivityPageFixture })
    },
    device: () =>
      assetChoicesStore.useStore.setState({
        choices: choice === undefined ? {} : { [assetId]: choice },
      }),
  })

/** Named by the registry only: Listed, without the green seal; on Home by itself. */
export const ListedAsset = otherToken(listedHoldingFixture)

export const ListedAssetHidden = otherToken(listedHoldingFixture, 'hidden')

/** USDt's ticker on another asset: the warning. */
export const SameTickerAsset = otherToken(sameTickerHoldingFixture)

/** In no registry: raw units, and the full ID to check. */
export const UnlistedAsset = otherToken(unlistedHoldingFixture)

/** Put on Home by the person. */
export const UnlistedAssetOnHome = otherToken(unlistedHoldingFixture, 'home')

/** Bitcoin Signet's coin: a test network, no registry to be listed in, no asset ID or explorer page. */
export const TestNetworkAsset = appStory({
  route: routeOf(btcAssetIdFixture),
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, {
      scope: bitcoinScopeFixture,
      assetId: btcAssetIdFixture,
      page: emptyActivityPageFixture,
    })
  },
})

const tokenRoute = routeOf(tokenOn('Ethereum'))

/** One token on eight networks: the total unfolds to how much each has. */
export const SeveralNetworks = appStory({
  route: tokenRoute,
  cache: client => seedTokenNetworks(client),
})

/** Lightning and nodes of two networks behind one total. */
export const SeveralNetworksLightning = appStory({
  route: routeOf(tokenOn('Ethereum'), 'lightning'),
  cache: client => seedTokenNetworks(client),
})

/** One network still syncs: the total of the rest. */
export const SeveralNetworksOneSyncing = appStory({
  route: tokenRoute,
  cache: client => seedTokenNetworks(client, { unread: { Solana: 'loading' } }),
})

/** One network could not be read: it comes first once unfolded. */
export const SeveralNetworksOneFailed = appStory({
  route: tokenRoute,
  cache: client => seedTokenNetworks(client, { unread: { Solana: 'error' } }),
})

/** Four networks: all of them unfold, none behind "more". */
export const FourNetworks = appStory({
  route: tokenRoute,
  cache: client =>
    seedTokenNetworks(client, { off: ['Solana', 'Polygon', 'Optimism', 'BNB Chain'] }),
})

/** The holdings are still being read: the page's shape, with nothing in it yet. */
export const HoldingsLoading = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
  },
})

/** The amounts masked: stars in the total and the legend, the groove empty. */
export const AmountsHidden = appStory({
  route,
  cache: seedLightning,
  device: () => hiddenAmountsStore.useStore.setState({ isHidden: true }),
})

export const ActivityEmpty = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, { page: emptyActivityPageFixture })
  },
})

/** The asset is known, its activity is still being read: the list's cards, empty. */
export const ActivityLoading = appStory({ route, cache: seedAsset })

/** The wallet's first sync since the unlock is still reading the activity. */
export const ActivitySyncing = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, { page: unscannedActivityPageFixture })
  },
})

export const ActivityLoadFailed = appStory({
  route,
  cache: client => {
    seedAsset(client)
    client.setQueryData(walletQueries.pendingTransfers(liquidScopeFixture).queryKey, [])
    seedQueryError(
      client,
      walletQueries.activity(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('The scan failed'),
    )
  },
})

/** A transaction a dapp signed and did not send, listed first under "Pending". */
export const HeldTransactionPending = appStory({
  route,
  cache: client => {
    seedAsset(client)
    client.setQueryData(
      walletQueries.heldTransactions(liquidScopeFixture).queryKey,
      lbtcHeldTransactionsFixture,
    )
    seedWalletActivity(client)
  },
})

/** A send from this app the scan does not list yet, and a scanned unconfirmed transaction. */
export const PendingTransfers = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, {
      page: lbtcUnconfirmedPageFixture,
      pendingTransfers: lbtcPendingTransfersFixture,
    })
  },
})

/** Lightning on, its activity failed: the wallet's own rows under the failure. */
export const LightningActivityLoadFailed = appStory({
  route,
  cache: client => {
    seedLightningNode(client)
    seedWalletActivity(client)
    seedQueryError(
      client,
      lightningQueries.activity(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('Could not reach the Lightning service'),
    )
  },
})
