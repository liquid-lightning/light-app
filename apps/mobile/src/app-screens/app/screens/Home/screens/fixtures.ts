import type {
  ActivityPage,
  ConnectedDappView,
  HeldTransaction,
  LightningAvailability,
  LightningChannels,
  MergedActivityItem,
  MergedActivityPage,
  PendingTransfer,
  WalletScope,
} from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import {
  accountGroupFixture,
  bitcoinScopeFixture,
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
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
  nextCursor: null,
}

export const emptyActivityPageFixture: ActivityPage = { items: [], nextCursor: null }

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
    holding: [{ amount: '-300000', assetId: lbtcAssetIdFixture }],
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
      total: '500000000',
      spendable: '340000000',
      receivable: '140000000',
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

/** Two dapps connected to the selected account. */
export const connectedDappsFixture: ConnectedDappView[] = [
  {
    sessionId: 'dapp-session:sideswap',
    requester: {
      metadata: { name: 'SideSwap', url: 'https://sideswap.io', icons: [] },
      verified: { origin: 'https://sideswap.io', validation: 'VALID' },
    },
    accountGroupIds: [accountGroupFixture.id],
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

/** The L-BTC feed with Lightning on: the wallet's and the node's activity merged. */
export function seedMergedActivity(client: QueryClient, page = lbtcMergedActivityPageFixture) {
  client.setQueryData(lightningQueries.activity(liquidScopeFixture, lbtcAssetIdFixture).queryKey, {
    pages: [page],
    pageParams: [null],
  })
  client.setQueryData(walletQueries.pendingTransfers(liquidScopeFixture).queryKey, [])
}
