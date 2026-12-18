import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  confirmedUtxoFixture,
  nodeInfoFixture,
  seedNodeRunning,
  unconfirmedUtxoFixture,
} from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

const unconfirmedTxid = unconfirmedUtxoFixture.txid
const receivedTxid = confirmedUtxoFixture.txid

/** Unconfirmed then newest first, as the node lists them. */
const historyFixture: LightningNodeHistoryEntry[] = [
  {
    transaction: {
      txid: unconfirmedTxid,
      blockHeight: null,
      time: null,
      lightning: {
        inputs: [],
        outputs: [{ index: 0, amount: '1500000', isFee: false }],
      },
      assets: null,
    },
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
        inputs: [{ txid: receivedTxid, index: 1 }],
        outputs: [{ index: 1, amount: '9967000', isFee: false }],
      },
      assets: {
        amounts: [{ assetId: lbtcAssetIdFixture, amount: '10000000' }],
        fee: '0',
        outputs: [],
      },
    },
    kind: 'fee-top-up',
    lines: [{ assetId: lbtcAssetIdFixture, amount: '10000000', transfer: true }],
    fee: '33000',
    inputs: [],
    outputs: [],
  },
  {
    transaction: {
      txid: receivedTxid,
      blockHeight: 1_842_100,
      time: null,
      lightning: {
        inputs: [],
        outputs: [{ index: 0, amount: '50000000', isFee: false }],
      },
      assets: null,
    },
    kind: 'move',
    lines: [{ assetId: lbtcAssetIdFixture, amount: '50000000', transfer: false }],
    fee: '0',
    inputs: [],
    outputs: [{ index: 0, utxo: confirmedUtxoFixture }],
  },
]

function seedHistory(client: QueryClient, history: LightningNodeHistoryEntry[]) {
  seedNodeRunning(client)
  client.setQueryData(lightningQueries.node(liquidScopeFixture).queryKey, nodeInfoFixture)
  client.setQueryData(lightningQueries.nodeHistory(liquidScopeFixture).queryKey, history)
}

export const Default = appStory({ route, cache: client => seedHistory(client, historyFixture) })

/** A confirmed transaction's details open, from its `txid`. */
export const TransactionOpen = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
    params: {
      accountGroupId: accountGroupFixture.id,
      chainId: liquidTestnetFixture.id,
      txid: receivedTxid,
    },
  },
  cache: client => seedHistory(client, historyFixture),
})

/** An unconfirmed transaction's details open. */
export const UnconfirmedOpen = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
    params: {
      accountGroupId: accountGroupFixture.id,
      chainId: liquidTestnetFixture.id,
      txid: unconfirmedTxid,
    },
  },
  cache: client => seedHistory(client, historyFixture),
})

export const Empty = appStory({ route, cache: client => seedHistory(client, []) })

export const Loading = appStory({ route, cache: client => seedNodeRunning(client) })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.nodeHistory(liquidScopeFixture),
      new Error('The node is unreachable'),
    )
  },
})
