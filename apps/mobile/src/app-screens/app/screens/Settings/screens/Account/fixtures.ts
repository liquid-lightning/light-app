import {
  type ChainRecord,
  type ChainsState,
  type LightningScope,
  LIQUID_NETWORK_KINDS,
} from '@repo/wallet-core'
import { LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'

import { accountGroupFixture, chainsFixture } from '@/storybook/fixtures/wallet'

const liquidFixture: ChainRecord = {
  family: 'liquid',
  id: LIQUID_MAINNET_CHAIN_ID,
  name: 'Liquid',
  settings: {
    backend: { url: 'https://waterfalls.liquidwebwallet.org/liquid/api', waterfalls: true },
    explorerUrl: 'https://blockstream.info/liquid/',
    network: LIQUID_NETWORK_KINDS.MAINNET,
  },
}

/** A user-added Liquid network. */
const liquidRegtestFixture: ChainRecord = {
  family: 'liquid',
  id: `bip122:${'cd'.repeat(16)}`,
  name: 'Liquid Regtest',
  settings: {
    backend: { url: 'http://192.168.1.20:3000/api' },
    explorerUrl: 'http://192.168.1.20:5001/',
    network: LIQUID_NETWORK_KINDS.REGTEST,
  },
}

/** Every Liquid network beside the selected test ones. */
export const allLiquidChainsFixture: ChainsState = {
  ...chainsFixture,
  chains: [liquidFixture, ...chainsFixture.chains, liquidRegtestFixture],
}

export const liquidMainnetScopeFixture: LightningScope = {
  accountGroupId: accountGroupFixture.id,
  chainId: liquidFixture.id,
}

export const liquidRegtestScopeFixture: LightningScope = {
  accountGroupId: accountGroupFixture.id,
  chainId: liquidRegtestFixture.id,
}
