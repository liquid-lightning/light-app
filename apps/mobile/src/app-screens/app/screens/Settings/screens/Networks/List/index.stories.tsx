import {
  type ChainRecord,
  type ChainsState,
  BITCOIN_NETWORK_KINDS,
  LIQUID_NETWORK_KINDS,
} from '@repo/wallet-core'
import { BITCOIN_MAINNET_CHAIN_ID, LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'
import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { chainsFixture, seedSelection } from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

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

const localRegtestFixture: ChainRecord = {
  family: 'liquid',
  id: `bip122:${'ab'.repeat(16)}`,
  name: 'Local regtest',
  settings: {
    backend: { url: 'http://192.168.1.20:3000/api' },
    explorerUrl: 'http://192.168.1.20:5001/',
    network: LIQUID_NETWORK_KINDS.REGTEST,
  },
}

const allChains = [...mainChainsFixture, ...chainsFixture.chains, localRegtestFixture]

const mainSelectedFixture: ChainsState = {
  chains: allChains,
  isTest: false,
  selected: { bitcoin: BITCOIN_MAINNET_CHAIN_ID, liquid: LIQUID_MAINNET_CHAIN_ID },
}

export const Mainnet = appStory({
  route: '/settings/networks',
  cache: client => seedSelection(client, { chains: mainSelectedFixture }),
})

/** The test networks, one picked per family, one added by the user. */
export const Testnet = appStory({
  route: '/settings/networks',
  cache: client => seedSelection(client, { chains: { ...chainsFixture, chains: allChains } }),
})
