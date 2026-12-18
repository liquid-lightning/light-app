import type { LightningNodeInfo, LightningUtxo } from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  lbtcAssetIdFixture,
  seedHoldings,
  seedSelection,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'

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

/** One output of each status, in both node wallets. */
export const utxosFixture: LightningUtxo[] = [
  confirmedUtxoFixture,
  {
    wallet: 'assets',
    txid: '4b7d9e1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b',
    vout: 1,
    assetId: usdtAssetIdFixture,
    amount: '2500000000000',
    address:
      'tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn',
    status: 'confirmed',
    reserved: true,
    blockHeight: null,
    confirmations: 12,
  },
  unconfirmedUtxoFixture,
  {
    wallet: 'lightning',
    txid: 'e7a9c1b3d5f7e9a1c3b5d7f9e1a3c5b7d9f1e3a5c7b9d1f3e5a7c9b1d3f5e7a9',
    vout: 2,
    assetId: lbtcAssetIdFixture,
    amount: '20000000',
    address: 'tex1qk7l9m1n3p5q7r9s1t3u5v7w9x1y3z5a7b9c1d3',
    status: 'spent',
    reserved: false,
    blockHeight: 1_841_950,
    confirmations: null,
  },
  {
    wallet: 'lightning',
    txid: 'a1c3e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3',
    vout: 0,
    assetId: lbtcAssetIdFixture,
    amount: '625000',
    address: null,
    status: 'immature',
    reserved: false,
    blockHeight: 1_842_290,
    confirmations: null,
  },
]

/** The fixture account on the Liquid testnet with Lightning on and its node running. */
export function seedNodeRunning(
  client: QueryClient,
  options?: Parameters<typeof seedLightningOn>[1],
) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningOn(client, options)
}
