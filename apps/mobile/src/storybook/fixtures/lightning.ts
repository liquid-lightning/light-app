import type {
  LightningAsset,
  LightningAvailability,
  LightningBalances,
  LightningNodeHistoryEntry,
  LightningNodeInfo,
  LightningOperation,
  LightningScope,
  LightningStatus,
  LightningUtxo,
} from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'

import {
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  seedHoldings,
  seedSelection,
  usdtAssetIdFixture,
} from './wallet'

export const lightningAvailabilityFixture: LightningAvailability = {
  available: true,
  isTestNetwork: true,
}

/** What the passive read of a running node returns: no readiness, no assets. */
export const passiveOnStatusFixture: LightningStatus = {
  state: 'on',
  custody: 'service',
  readiness: null,
  assets: [],
}

/** A running node with a channel in each asset, as the active read returns it. */
export const activeOnStatusFixture: LightningStatus = {
  state: 'on',
  custody: 'service',
  readiness: 'ready',
  assets: [
    {
      assetId: lbtcAssetIdFixture,
      canSend: '340000000',
      canReceive: '160000000',
      readiness: 'ready',
    },
    {
      assetId: usdtAssetIdFixture,
      canSend: '1500000000000',
      canReceive: '3500000000000',
      readiness: 'ready',
    },
  ],
}

export const lbtcLightningAssetFixture: LightningAsset = {
  assetId: lbtcAssetIdFixture,
  providerAssetId: 'lbtc',
  symbol: 'L-BTC',
  name: 'Liquid Bitcoin',
  precision: 8,
  isNative: true,
  price: null,
}

export const usdtLightningAssetFixture: LightningAsset = {
  assetId: usdtAssetIdFixture,
  providerAssetId: 'usdt',
  symbol: 'USDt',
  name: 'Tether USD',
  precision: 8,
  isNative: false,
  // 1 USDt ≈ 1,000 sat.
  price: { fromAssetId: lbtcAssetIdFixture, ratePpm: '10', feeBase: '1000' },
}

export const lightningAssetsFixture: LightningAsset[] = [
  lbtcLightningAssetFixture,
  usdtLightningAssetFixture,
]

export const lightningBalancesFixture: LightningBalances = {
  assets: [
    {
      assetId: lbtcAssetIdFixture,
      inChannels: '350000000',
      moving: '0',
      onNode: '50000000',
      onNodeConfirmed: '50000000',
      canSend: '340000000',
      canReceive: '160000000',
    },
    {
      assetId: usdtAssetIdFixture,
      inChannels: '1500000000000',
      moving: '0',
      onNode: '0',
      onNodeConfirmed: '0',
      canSend: '1500000000000',
      canReceive: '3500000000000',
    },
  ],
  feeBalance: '25000000',
}

/**
 * Lightning on for `scope`, its node running: what the Lightning guard, the node gate and the
 * pages over them read; nothing under way unless `operations` says so. Each part can be replaced for a story about that state.
 */
export function seedLightningOn(
  client: QueryClient,
  {
    scope = liquidScopeFixture,
    availability = lightningAvailabilityFixture,
    passive = passiveOnStatusFixture,
    active = activeOnStatusFixture,
    assets = lightningAssetsFixture,
    balances = lightningBalancesFixture,
    operations = [],
  }: {
    scope?: LightningScope
    availability?: LightningAvailability
    passive?: LightningStatus
    active?: LightningStatus
    assets?: LightningAsset[]
    balances?: LightningBalances
    operations?: LightningOperation[]
  } = {},
) {
  client.setQueryData(lightningQueries.availability(scope).queryKey, availability)
  client.setQueryData(lightningQueries.status(scope, 'passive').queryKey, passive)
  client.setQueryData(lightningQueries.status(scope, 'active').queryKey, active)
  client.setQueryData(lightningQueries.assets(scope).queryKey, assets)
  client.setQueryData(lightningQueries.balances(scope).queryKey, balances)
  client.setQueryData(lightningQueries.operations(scope).queryKey, operations)
}

/** The fixture account on the Liquid testnet with Lightning on and its node running. */
export function seedNodeRunning(
  client: QueryClient,
  options?: Parameters<typeof seedLightningOn>[1],
) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningOn(client, options)
}

const NODE_ID = '02a1633cafcc01ebfb6d78e39f687a1f0995c62fc95f51ead10a02ee0be551b5dc'

export const nodeInfoFixture: LightningNodeInfo = {
  id: NODE_ID,
  alias: 'lightspear-test',
  color: '#3399ff',
  network: 'liquid-testnet',
  blockHeight: 1_842_310,
  version: 'v24.11.1',
  peers: 3,
  activeChannels: 2,
  inactiveChannels: 0,
  pendingChannels: 0,
  feesCollected: '12500',
  addresses: ['node.example.com:9735'],
  connectString: `${NODE_ID}@node.example.com:9735`,
}

export const confirmedUtxoFixture: LightningUtxo = {
  wallet: 'lightning',
  txid: '9f1c2a7be04d3e8f61a5c0d2b7e9f4a3c6d8e1f0b2a4c6d8e0f1a3b5c7d9e1f3',
  vout: 0,
  assetId: lbtcAssetIdFixture,
  amount: '50000000',
  address: 'tex1q9s6x0l7h2k3m4n5p6q7r8s9t0u2v3w4x5y6z7a',
  status: 'confirmed',
  reserved: false,
  blockHeight: 1_842_100,
  confirmations: null,
}

export const unconfirmedUtxoFixture: LightningUtxo = {
  wallet: 'lightning',
  txid: 'c3e5a7b9d1f3e5a7c9b1d3f5e7a9c1b3d5f7e9a1c3b5d7f9e1a3c5b7d9f1e3a5',
  vout: 0,
  assetId: lbtcAssetIdFixture,
  amount: '1500000',
  address: 'tex1qg3m8n2p4q6r8s0t2u4v6w8x0y2z4a6b8c0d2e4',
  status: 'unconfirmed',
  reserved: false,
  blockHeight: null,
  confirmations: null,
}

/** Unconfirmed then newest first, as the node lists them. */
export const nodeHistoryFixture: LightningNodeHistoryEntry[] = [
  {
    transaction: {
      txid: unconfirmedUtxoFixture.txid,
      blockHeight: null,
      time: null,
      lightning: {
        inputs: [],
        outputs: [{ index: 0, amount: '1500000', isFee: false }],
      },
      assets: null,
    },
    at: FIXTURE_NOW,
    kind: 'move',
    lines: [{ assetId: lbtcAssetIdFixture, amount: '1500000', transfer: false }],
    fee: '0',
    inputs: [],
    outputs: [{ index: 0, utxo: unconfirmedUtxoFixture }],
  },
  {
    transaction: {
      txid: '4b7d9e1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b',
      blockHeight: 1_842_299,
      time: FIXTURE_NOW - 2 * 3_600_000,
      lightning: null,
      assets: {
        amounts: [{ assetId: usdtAssetIdFixture, amount: '-500000000000' }],
        fee: '33000',
        outputs: [
          {
            assetId: usdtAssetIdFixture,
            amount: '500000000000',
            address:
              'tlq1qqw3d8p0k5a2s7f9g4h6j8k1l3z5x7c9v2b4n6m8q0w2e4r6t8y0u2i4o6p8a0s2d4f6g8h0j2k4l6z8x0c2v4b6n8m0',
          },
        ],
      },
    },
    at: FIXTURE_NOW - 2 * 3_600_000,
    kind: 'move',
    lines: [{ assetId: usdtAssetIdFixture, amount: '-500000000000', transfer: false }],
    fee: '33000',
    inputs: [],
    outputs: [],
  },
  {
    transaction: {
      txid: 'f2d4b6a8c0e2f4d6b8a0c2e4f6d8b0a2c4e6f8d0b2a4c6e8f0d2b4a6c8e0f2d4',
      blockHeight: 1_842_150,
      time: null,
      lightning: {
        inputs: [{ txid: confirmedUtxoFixture.txid, index: 1 }],
        outputs: [{ index: 1, amount: '9967000', isFee: false }],
      },
      assets: {
        amounts: [{ assetId: lbtcAssetIdFixture, amount: '10000000' }],
        fee: '0',
        outputs: [],
      },
    },
    at: FIXTURE_NOW - 26 * 3_600_000,
    kind: 'fee-top-up',
    lines: [{ assetId: lbtcAssetIdFixture, amount: '10000000', transfer: true }],
    fee: '33000',
    inputs: [],
    outputs: [],
  },
  {
    transaction: {
      txid: confirmedUtxoFixture.txid,
      blockHeight: 1_842_100,
      time: null,
      lightning: {
        inputs: [],
        outputs: [{ index: 0, amount: '50000000', isFee: false }],
      },
      assets: null,
    },
    at: FIXTURE_NOW - 5 * 24 * 3_600_000,
    kind: 'move',
    lines: [{ assetId: lbtcAssetIdFixture, amount: '50000000', transfer: false }],
    fee: '0',
    inputs: [],
    outputs: [{ index: 0, utxo: confirmedUtxoFixture }],
  },
]

/** The node's own transactions read, with its tip. */
export function seedNodeHistory(client: QueryClient, history: LightningNodeHistoryEntry[]) {
  client.setQueryData(lightningQueries.node(liquidScopeFixture).queryKey, nodeInfoFixture)
  client.setQueryData(lightningQueries.nodeHistory(liquidScopeFixture).queryKey, history)
}
