import type {
  AccountHoldings,
  ActivityPage,
  ConnectedDappView,
  HeldTransaction,
  Holding,
  LightningAvailability,
  LightningChannels,
  LightningInvoice,
  LightningOperation,
  LightningOperationStep,
  MergedActivityItem,
  MergedActivityPage,
  PendingTransfer,
  WalletScope,
  WithdrawReview,
} from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { confirmedUtxoFixture, nodeHistoryFixture } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  bitcoinScopeFixture,
  btcHoldingFixture,
  FIXTURE_NOW,
  holdingsFixture,
  lbtcAssetIdFixture,
  lbtcHoldingFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
  usdtHoldingFixture,
} from '@/storybook/fixtures/wallet'

const HOUR_S = 3600
const DAY_S = 24 * HOUR_S
const nowS = FIXTURE_NOW / 1000

/** The L-BTC transactions the wallet scanned: received today and yesterday, sent last week. */
export const lbtcActivityPageFixture: ActivityPage = {
  items: [
    {
      changes: [{ amount: '250000', assetId: lbtcAssetIdFixture }],
      fee: '0',
      timestamp: nowS - 2 * HOUR_S,
      txid: 'a1f3c6e2b7d84f0e9c5a2b1d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f',
    },
    {
      changes: [{ amount: '1000000', assetId: lbtcAssetIdFixture }],
      fee: '0',
      timestamp: nowS - DAY_S - 3 * HOUR_S,
      txid: 'b2e4d7f3c8e95a1f0d6b3c2e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a',
    },
    {
      changes: [{ amount: '-120000', assetId: lbtcAssetIdFixture }],
      fee: '26',
      label: { action: 'Swap', origin: 'https://sideswap.io' },
      timestamp: nowS - 6 * DAY_S,
      txid: 'c3f5e8a4d9fa6b2a1e7c4d3f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b',
    },
  ],
  isScanned: true,
  nextCursor: null,
}

/** A scanned L-BTC transaction not confirmed yet. */
export const lbtcUnconfirmedPageFixture: ActivityPage = {
  items: [
    {
      changes: [{ amount: '50000', assetId: lbtcAssetIdFixture }],
      fee: '0',
      timestamp: null,
      txid: 'd4a6f9b5eaab7c3b2f8d5e4a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c',
    },
    ...lbtcActivityPageFixture.items,
  ],
  isScanned: true,
  nextCursor: null,
}

export const emptyActivityPageFixture: ActivityPage = {
  items: [],
  isScanned: true,
  nextCursor: null,
}

/** As the wallet's activity reads until its first sync since the unlock lands. */
export const unscannedActivityPageFixture: ActivityPage = {
  ...emptyActivityPageFixture,
  isScanned: false,
}

/** An L-BTC send from this app the scan does not list yet. */
export const lbtcPendingTransfersFixture: PendingTransfer[] = [
  {
    amount: '75000',
    assetId: lbtcAssetIdFixture,
    createdAt: FIXTURE_NOW - 60_000,
    txid: 'e5b7a0c6fbbc8d4c3a9e6f5b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d',
  },
]

/** An L-BTC transaction a dapp had signed and not sent yet. */
export const lbtcHeldTransactionsFixture: HeldTransaction[] = [
  {
    action: 'Swap',
    origin: 'https://sideswap.io',
    at: FIXTURE_NOW - 10 * 60_000,
    // What its inputs hold, as the core sums them: never negative.
    holding: [{ amount: '300000', assetId: lbtcAssetIdFixture }],
    txid: 'f6c8b1d7acdd9e5d4b0f7a6c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e',
  },
]

/** The L-BTC feed with Lightning on: wallet transactions, a paid invoice and a payment in flight. */
export const lbtcMergedActivityPageFixture: MergedActivityPage = {
  items: [
    {
      source: 'lightning',
      item: {
        kind: 'payment',
        at: FIXTURE_NOW - 5 * 60_000,
        detail: {
          paymentHash: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
          status: 'pending',
          assetId: lbtcAssetIdFixture,
          amount: '21000000',
          sent: null,
          fee: null,
          preimage: null,
          destination: '02f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2',
          parts: null,
          createdAt: FIXTURE_NOW - 5 * 60_000,
          completedAt: null,
          description: 'Coffee',
          bolt11: 'lntb210u1pjexample',
          bolt12: null,
          routing: true,
        },
      },
    },
    {
      source: 'lightning',
      item: {
        kind: 'invoice',
        at: FIXTURE_NOW - 3 * 3600_000,
        invoice: {
          paymentHash: '2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c',
          assetId: lbtcAssetIdFixture,
          amount: '50000000',
          description: 'Dinner split',
          label: 'storybook-invoice-1',
          shareText: 'lntb500u1pjexample',
          qrText: 'LNTB500U1PJEXAMPLE',
          status: 'paid',
          createdAt: FIXTURE_NOW - 4 * 3600_000,
          paidAt: FIXTURE_NOW - 3 * 3600_000,
          received: '50000000',
          expiresAt: FIXTURE_NOW + 20 * 3600_000,
          preimage: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
        },
      },
    },
    ...lbtcActivityPageFixture.items.map((entry): MergedActivityItem => ({
      source: 'wallet',
      entry,
      node: null,
    })),
  ],
  isScanned: true,
  nextCursor: null,
}

/** An offer paid whose outcome the node never told, over the merged L-BTC feed. */
export const unresolvedBolt12PageFixture: MergedActivityPage = {
  items: [
    {
      source: 'lightning',
      item: {
        kind: 'bolt12-payment',
        at: FIXTURE_NOW - 2 * 60_000,
        payment: {
          request:
            'lno1qgsyxjtl6luzd9t3pr62xr7eemp6awnejusgf6gw45q75vcfqqqqqqq2p32x2um5ypmx2cm5dae8x93',
          status: 'unknown',
          assetId: lbtcAssetIdFixture,
          amount: '15000000',
          description: 'Podcast tip',
          createdAt: FIXTURE_NOW - 2 * 60_000,
        },
      },
    },
    ...lbtcMergedActivityPageFixture.items,
  ],
  isScanned: true,
  nextCursor: null,
}

/** The node's channels: one live in each asset, and one closed. */
export const lightningChannelsFixture: LightningChannels = {
  open: [
    {
      id: 'channel-lbtc',
      peerId: '03a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
      peerAlias: 'Swap service',
      peerConnected: true,
      assetId: lbtcAssetIdFixture,
      state: 'normal',
      providerState: 'CHANNELD_NORMAL',
      ours: '350000000',
      total: '520000000',
      spendable: '340000000',
      receivable: '160000000',
      shortChannelId: '1234x5x0',
      fundingTxid: '4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e',
      opener: 'local',
      isPrivate: false,
      ourReserve: '5000000',
      feeBase: '1000',
      feePpm: 10,
    },
    {
      id: 'channel-usdt',
      peerId: '03a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
      peerAlias: 'Swap service',
      peerConnected: true,
      assetId: usdtAssetIdFixture,
      state: 'opening',
      providerState: 'CHANNELD_AWAITING_LOCKIN',
      ours: '1500000000000',
      total: '5000000000000',
      spendable: '0',
      receivable: '0',
      shortChannelId: null,
      fundingTxid: '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f',
      opener: 'local',
      isPrivate: false,
      ourReserve: null,
      feeBase: null,
      feePpm: null,
    },
  ],
  closed: [],
}

/** The node's channels with the L-BTC one changed by `change`. */
export function withLbtcChannel(
  change: Partial<LightningChannels['open'][number]>,
): LightningChannels {
  return {
    ...lightningChannelsFixture,
    open: lightningChannelsFixture.open.map(channel =>
      channel.assetId === lbtcAssetIdFixture ? { ...channel, ...change } : channel,
    ),
  }
}

/** The node's channels without an L-BTC one. */
export const noLbtcChannelFixture: LightningChannels = {
  ...lightningChannelsFixture,
  open: lightningChannelsFixture.open.filter(channel => channel.assetId !== lbtcAssetIdFixture),
}

/** The node's channels with a second L-BTC channel, opening. */
export const severalLbtcChannelsFixture: LightningChannels = {
  ...lightningChannelsFixture,
  open: [
    ...lightningChannelsFixture.open,
    { ...lightningChannelsFixture.open[0], id: 'channel-lbtc-2', state: 'opening' },
  ],
}

const step = (
  change: Pick<LightningOperationStep, 'kind' | 'status'> & Partial<LightningOperationStep>,
): LightningOperationStep => ({
  amount: '100000000',
  assetId: lbtcAssetIdFixture,
  fee: '299000',
  txid:
    change.status === 'sent' || change.status === 'done'
      ? 'a1f3c6e2b7d84f0e9c5a2b1d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f'
      : null,
  ...change,
})

/** A second L-BTC channel opening: its money still on the way to the node, which lists none yet. */
export const openingOperationFixture: LightningOperation = {
  id: 'operation-open',
  kind: 'open-channel',
  assetId: lbtcAssetIdFixture,
  amount: '100000000',
  channelId: null,
  steps: [
    step({ kind: 'top-up', status: 'sent', amount: '100299000' }),
    step({ kind: 'open', status: 'waiting' }),
  ],
  status: 'running',
  stopCode: null,
  createdAt: FIXTURE_NOW - 2 * 60_000,
  updatedAt: FIXTURE_NOW - 60_000,
}

/** The same opening stopped: the money is on the node, the service did not open the channel. */
export const stoppedOperationFixture: LightningOperation = {
  ...openingOperationFixture,
  id: 'operation-stopped',
  steps: [
    step({ kind: 'top-up', status: 'done', amount: '100299000' }),
    step({ kind: 'open', status: 'failed' }),
  ],
  status: 'stopped',
  stopCode: 'provider',
}

/** A third L-BTC channel closing, then its money back to the wallet. */
export const closingOperationFixture: LightningOperation = {
  ...openingOperationFixture,
  id: 'operation-close',
  kind: 'close-channel',
  amount: '200000000',
  channelId: 'channel-lbtc-3',
  steps: [
    step({ kind: 'close', status: 'done', amount: '200000000' }),
    step({ kind: 'withdraw', status: 'sent', amount: '199700000' }),
  ],
  createdAt: FIXTURE_NOW - 10 * 60_000,
}

/** A USDt channel opening: the wallet brings the node its fees, then the USDt. */
export const issuedOpeningOperationFixture: LightningOperation = {
  ...openingOperationFixture,
  id: 'operation-open-usdt',
  assetId: usdtAssetIdFixture,
  amount: '1000000000000',
  steps: [
    step({ kind: 'top-up', status: 'done', amount: '5000000' }),
    step({
      kind: 'top-up',
      status: 'sent',
      assetId: usdtAssetIdFixture,
      amount: '500000000000',
    }),
    step({
      kind: 'open',
      status: 'waiting',
      assetId: usdtAssetIdFixture,
      amount: '1000000000000',
      fee: '368000',
    }),
  ],
}

/** A closed USDt channel whose money stays on the node: the wallet could not bring the fees. */
export const issuedClosingStoppedOperationFixture: LightningOperation = {
  ...openingOperationFixture,
  id: 'operation-close-usdt',
  kind: 'close-channel',
  assetId: usdtAssetIdFixture,
  amount: '1000000000000',
  steps: [
    step({
      kind: 'close',
      status: 'done',
      assetId: usdtAssetIdFixture,
      amount: '1000000000000',
    }),
    step({ kind: 'top-up', status: 'failed', amount: '5000000' }),
    step({
      kind: 'withdraw',
      status: 'waiting',
      assetId: usdtAssetIdFixture,
      amount: null,
      fee: '368000',
    }),
  ],
  status: 'stopped',
  stopCode: 'provider',
}

/** The node's channels with the closing L-BTC one still listed. */
export const closingLbtcChannelsFixture: LightningChannels = {
  ...lightningChannelsFixture,
  open: [
    ...lightningChannelsFixture.open,
    {
      ...lightningChannelsFixture.open[0],
      id: 'channel-lbtc-3',
      ours: '200000000',
      spendable: '0',
      receivable: '0',
      state: 'closing',
    },
  ],
}

/** An L-BTC invoice still waiting to be paid. */
export const unpaidInvoiceFixture: LightningInvoice = {
  paymentHash: '9b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c',
  assetId: lbtcAssetIdFixture,
  amount: '10000000',
  description: 'Lunch',
  label: 'storybook-invoice-2',
  shareText: 'lntb100u1pjexample',
  qrText: 'LNTB100U1PJEXAMPLE',
  status: 'unpaid',
  createdAt: FIXTURE_NOW - 3600_000,
  paidAt: null,
  received: null,
  expiresAt: FIXTURE_NOW + 20 * 3600_000,
  preimage: null,
}

/** What is free on the node of each asset, and what stays there. */
export const lbtcNodeReviewFixture: WithdrawReview = {
  assetId: lbtcAssetIdFixture,
  available: '50000000',
  free: '24740000',
  fee: '260000',
  reserve: '25000000',
  nativeTopUp: null,
}

export const usdtNodeReviewFixture: WithdrawReview = {
  assetId: usdtAssetIdFixture,
  available: '500000000000',
  free: '500000000000',
  fee: '368000',
  reserve: null,
  nativeTopUp: null,
}

export function seedNodeReview(client: QueryClient, review: WithdrawReview) {
  client.setQueryData(
    lightningQueries.withdrawReview(liquidScopeFixture, {
      assetId: review.assetId,
      amount: { all: true },
    }).queryKey,
    review,
  )
}

/** Two dapps connected to the selected account. */
export const connectedDappsFixture: ConnectedDappView[] = [
  {
    sessionId: 'dapp-session:sideswap',
    requester: {
      metadata: { name: 'SideSwap', url: 'https://sideswap.io', icons: [] },
      verified: { origin: 'https://sideswap.io', validation: 'VALID' },
    },
    accountGroupIds: [accountGroupFixture.id],
    defaultAccountGroupId: accountGroupFixture.id,
    chains: [
      {
        chainId: liquidTestnetFixture.id,
        family: 'liquid',
        name: liquidTestnetFixture.name,
        methods: [{ id: 'liquid_getAddress', read: true }],
        preApproved: [],
        notifications: [],
      },
    ],
    connectedAt: FIXTURE_NOW - 2 * 24 * 3600_000,
    expiresAt: FIXTURE_NOW + 5 * 24 * 3600_000,
  },
  {
    sessionId: 'dapp-session:liquid-dex',
    requester: {
      metadata: { name: 'Liquid DEX', url: 'https://dex.example', icons: [] },
      verified: { origin: 'https://dex.example', validation: 'UNKNOWN' },
    },
    accountGroupIds: [accountGroupFixture.id],
    defaultAccountGroupId: accountGroupFixture.id,
    chains: [],
    connectedAt: FIXTURE_NOW - 3600_000,
    expiresAt: FIXTURE_NOW + 7 * 24 * 3600_000,
  },
]

const unavailableFixture: LightningAvailability = {
  available: false,
  reason: 'no-service-for-chain',
}

/** No Lightning service on either selected network. */
export function seedLightningUnavailable(client: QueryClient) {
  for (const scope of [liquidScopeFixture, bitcoinScopeFixture]) {
    client.setQueryData(lightningQueries.availability(scope).queryKey, unavailableFixture)
  }
}

/** The wallet's scanned activity of `assetId` and the transfers it still waits on. */
export function seedWalletActivity(
  client: QueryClient,
  {
    scope = liquidScopeFixture,
    assetId = lbtcAssetIdFixture,
    page = lbtcActivityPageFixture,
    pendingTransfers = [],
  }: {
    scope?: WalletScope
    assetId?: string
    page?: ActivityPage
    pendingTransfers?: PendingTransfer[]
  } = {},
) {
  client.setQueryData(walletQueries.activity(scope, assetId).queryKey, {
    pages: [page],
    pageParams: [null],
  })
  client.setQueryData(walletQueries.pendingTransfers(scope).queryKey, pendingTransfers)
}

/** The feed with channels opened, closed and one that stopped, each its operation's one row. */
export const operationsActivityPageFixture: MergedActivityPage = {
  items: [
    ...[
      openingOperationFixture,
      stoppedOperationFixture,
      {
        ...openingOperationFixture,
        id: 'operation-opened',
        status: 'done' as const,
        steps: openingOperationFixture.steps.map(done => ({ ...done, status: 'done' as const })),
      },
      {
        ...closingOperationFixture,
        status: 'done' as const,
        steps: closingOperationFixture.steps.map(done => ({ ...done, status: 'done' as const })),
      },
    ].map((operation): MergedActivityItem => ({
      source: 'lightning',
      item: { kind: 'operation', at: operation.createdAt, operation },
    })),
    ...lbtcMergedActivityPageFixture.items,
  ],
  isScanned: true,
  nextCursor: null,
}

/** Coins sent to the node's own address, in the feed over the rest. */
export const nodeTransactionPageFixture: MergedActivityPage = {
  items: [
    ...nodeHistoryFixture
      .filter(({ transaction }) => transaction.txid === confirmedUtxoFixture.txid)
      .map(({ transaction }): MergedActivityItem => ({
        source: 'lightning',
        item: {
          kind: 'node-transaction',
          at: FIXTURE_NOW - 2 * 3_600_000,
          activity: {
            transaction,
            kind: 'move',
            assetId: lbtcAssetIdFixture,
            amount: '50000000',
          },
        },
      })),
    ...lbtcMergedActivityPageFixture.items,
  ],
  isScanned: true,
  nextCursor: null,
}

/** The L-BTC feed with Lightning on: the wallet's and the node's activity merged. */
export function seedMergedActivity(client: QueryClient, page = lbtcMergedActivityPageFixture) {
  client.setQueryData(lightningQueries.activity(liquidScopeFixture, lbtcAssetIdFixture).queryKey, {
    pages: [page],
    pageParams: [null],
  })
  client.setQueryData(walletQueries.pendingTransfers(liquidScopeFixture).queryKey, [])
}

/** USDt in both places: 60 in the wallet, 40 in a Lightning channel. */
export const splitUsdtHoldingFixture: Holding = {
  ...usdtHoldingFixture,
  positions: [
    {
      source: 'onchain',
      amount: '6000000000',
      asset: {
        amount: '6000000000',
        assetId: usdtAssetIdFixture,
        decimals: 8,
        isNative: false,
        name: 'Tether USD',
        symbol: 'USDt',
        family: 'liquid',
        details: { isNative: false, issuerDomain: 'tether.to', verified: true },
      },
    },
    {
      source: 'lightning',
      amount: '4000000000',
      amounts: {
        inChannels: '4000000000000',
        moving: '0',
        onNode: '0',
        onNodeConfirmed: '0',
        canSend: '3920000000000',
        canReceive: '1470000000000',
      },
      custody: 'service',
      hasChannel: true,
      price: { ratePpm: '10', worth: '40000000' },
    },
  ],
  total: '10000000000',
}

/** The account's holdings with USDt in both places. */
export const splitHoldingsFixture: AccountHoldings = {
  ...holdingsFixture,
  assets: [lbtcHoldingFixture, splitUsdtHoldingFixture, btcHoldingFixture],
}
