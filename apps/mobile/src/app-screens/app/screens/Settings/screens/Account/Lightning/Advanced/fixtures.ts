import type { LightningUtxo } from '@repo/wallet-core'

import { confirmedUtxoFixture, unconfirmedUtxoFixture } from '@/storybook/fixtures/lightning'
import { lbtcAssetIdFixture, usdtAssetIdFixture } from '@/storybook/fixtures/wallet'

/** The node's outputs of each status, native and issued. */
export const utxosFixture: LightningUtxo[] = [
  confirmedUtxoFixture,
  {
    ...confirmedUtxoFixture,
    txid: 'c81e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f970a2d',
    vout: 1,
    amount: '20000000',
    address: 'tex1qf7r9k2m4n6p8q0s2t4v6w8y0z2a4c6e8g0h2j4',
    blockHeight: 1_841_990,
  },
  {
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
