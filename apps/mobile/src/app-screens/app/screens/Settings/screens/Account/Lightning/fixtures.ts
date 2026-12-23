import {
  type ChainRecord,
  type ChainsState,
  type LightningChannel,
  type LightningChannels,
  type LightningScope,
  LIQUID_NETWORK_KINDS,
} from '@repo/wallet-core'

import {
  accountGroupFixture,
  chainsFixture,
  lbtcAssetIdFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'

/** A user-added Liquid network: no Lightning service serves it. */
export const liquidRegtestFixture: ChainRecord = {
  family: 'liquid',
  id: `bip122:${'cd'.repeat(16)}`,
  name: 'Liquid Regtest',
  settings: {
    backend: { url: 'http://192.168.1.20:3000/api' },
    explorerUrl: 'http://192.168.1.20:5001/',
    network: LIQUID_NETWORK_KINDS.REGTEST,
  },
}

/** Liquid Regtest added and selected on Home: the selected Liquid network offers no Lightning. */
export const regtestSelectedChainsFixture: ChainsState = {
  chains: [...chainsFixture.chains, liquidRegtestFixture],
  isTest: true,
  selected: { ...chainsFixture.selected, liquid: liquidRegtestFixture.id },
}

export const liquidRegtestScopeFixture: LightningScope = {
  accountGroupId: accountGroupFixture.id,
  chainId: liquidRegtestFixture.id,
}

const swapServiceNodeId = '02f1a8c87607f415c8f22c00593002775941dea48869ce23096af27b0cfdcc0b69'

export const normalLbtcChannelFixture: LightningChannel = {
  id: '8f3c1d2e4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0',
  peerId: swapServiceNodeId,
  peerAlias: 'Swap service',
  peerConnected: true,
  assetId: lbtcAssetIdFixture,
  state: 'normal',
  providerState: 'CHANNELD_NORMAL',
  ours: '200000000',
  total: '400000000',
  spendable: '196000000',
  receivable: '196000000',
  shortChannelId: '1843210x12x0',
  fundingTxid: 'b6f1e0d9c8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1',
  opener: 'local',
  isPrivate: false,
  ourReserve: '4000000',
  feeBase: '1000',
  feePpm: 10,
}

export const normalUsdtChannelFixture: LightningChannel = {
  id: '1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809',
  peerId: swapServiceNodeId,
  peerAlias: 'Swap service',
  peerConnected: true,
  assetId: usdtAssetIdFixture,
  state: 'normal',
  providerState: 'CHANNELD_NORMAL',
  ours: '1500000000000',
  total: '5000000000000',
  spendable: '1500000000000',
  receivable: '3500000000000',
  shortChannelId: '1843302x7x1',
  fundingTxid: 'c7a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2',
  opener: 'local',
  isPrivate: false,
  ourReserve: null,
  feeBase: null,
  feePpm: null,
}

export const openingLbtcChannelFixture: LightningChannel = {
  id: '5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d',
  peerId: swapServiceNodeId,
  peerAlias: 'Swap service',
  peerConnected: true,
  assetId: lbtcAssetIdFixture,
  state: 'opening',
  providerState: 'DUALOPEND_AWAITING_LOCKIN',
  ours: '150000000',
  total: '300000000',
  spendable: '0',
  receivable: '0',
  shortChannelId: null,
  fundingTxid: 'd8b3a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3',
  opener: 'local',
  isPrivate: false,
  ourReserve: '3000000',
  feeBase: null,
  feePpm: null,
}

export const closingLbtcChannelFixture: LightningChannel = {
  id: '9a8b7c6d5e4f30211203f4e5d6c7b8a99a8b7c6d5e4f30211203f4e5d6c7b8a9',
  peerId: '03864ef025fde8fb587d989186ce6a4a186895ee44a926bfc370e2c366597a3f8f',
  peerAlias: null,
  peerConnected: false,
  assetId: lbtcAssetIdFixture,
  state: 'closing',
  providerState: 'CLOSINGD_COMPLETE',
  ours: '50000000',
  total: '100000000',
  spendable: '0',
  receivable: '0',
  shortChannelId: '1839877x3x0',
  fundingTxid: 'e9c4b3a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4',
  opener: 'remote',
  isPrivate: true,
  ourReserve: null,
  feeBase: '1000',
  feePpm: 1,
}

export const channelsFixture: LightningChannels = {
  open: [
    normalLbtcChannelFixture,
    normalUsdtChannelFixture,
    openingLbtcChannelFixture,
    closingLbtcChannelFixture,
  ],
  closed: [],
}
