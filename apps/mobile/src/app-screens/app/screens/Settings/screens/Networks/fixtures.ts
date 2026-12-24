import {
  BITCOIN_NETWORK_KINDS,
  type ChainRecord,
  type ChainsState,
  LIQUID_NETWORK_KINDS,
} from '@repo/wallet-core'
import { BITCOIN_MAINNET_CHAIN_ID, LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'

import { bitcoinSignetFixture, liquidTestnetFixture } from '@/storybook/fixtures/wallet'

const mainChainsFixture: ChainRecord[] = [
  {
    family: 'liquid',
    id: LIQUID_MAINNET_CHAIN_ID,
    name: 'Liquid',
    settings: {
      backend: { url: 'https://blockstream.info/liquid/api' },
      explorerUrl: 'https://blockstream.info/liquid/',
      network: LIQUID_NETWORK_KINDS.MAINNET,
    },
  },
  {
    family: 'bitcoin',
    id: BITCOIN_MAINNET_CHAIN_ID,
    name: 'Bitcoin',
    settings: {
      esploraUrl: 'https://blockstream.info/api',
      explorerUrl: 'https://blockstream.info/',
      network: BITCOIN_NETWORK_KINDS.MAINNET,
    },
  },
]

/** A user-added network. */
export const localRegtestFixture: ChainRecord = {
  family: 'liquid',
  id: `bip122:${'ab'.repeat(16)}`,
  name: 'Local regtest',
  settings: {
    backend: { url: 'http://192.168.1.20:3000/api' },
    explorerUrl: 'http://192.168.1.20:5001/',
    network: LIQUID_NETWORK_KINDS.REGTEST,
  },
}

const chains = [
  ...mainChainsFixture,
  liquidTestnetFixture,
  bitcoinSignetFixture,
  localRegtestFixture,
]

export const mainShownFixture: ChainsState = {
  chains,
  isTest: false,
  selected: [LIQUID_MAINNET_CHAIN_ID, BITCOIN_MAINNET_CHAIN_ID],
}

/** The built-in test networks shown, the custom one not. */
export const testShownFixture: ChainsState = {
  chains,
  isTest: true,
  selected: [liquidTestnetFixture.id, bitcoinSignetFixture.id],
}
