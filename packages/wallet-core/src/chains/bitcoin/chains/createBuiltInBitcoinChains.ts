import { BITCOIN_MAINNET_CHAIN_ID, BITCOIN_SIGNET_CHAIN_ID } from '@repo/wallet-rpc'

import type { ChainDraftOf } from '../../ChainRecord'
import {
  BITCOIN_FAMILY,
  BITCOIN_NETWORK_KINDS,
  type BitcoinChainRecord,
  type BitcoinChainSettings,
  type BuiltInBitcoinChainId,
} from './BitcoinChainRecord'

/**
 * The networks every wallet has and cannot remove, on Blockstream's public Esplora: the provider
 * the built-in Liquid mainnet already uses, serving Bitcoin mainnet and signet from the same API.
 */
const BITCOIN_BUILT_IN_CHAINS = {
  [BITCOIN_MAINNET_CHAIN_ID]: {
    name: 'Bitcoin',
    settings: {
      esploraUrl: 'https://blockstream.info/api',
      explorerUrl: 'https://blockstream.info/',
      network: BITCOIN_NETWORK_KINDS.MAINNET,
    },
  },
  [BITCOIN_SIGNET_CHAIN_ID]: {
    name: 'Bitcoin Signet',
    settings: {
      esploraUrl: 'https://blockstream.info/signet/api',
      explorerUrl: 'https://blockstream.info/signet/',
      network: BITCOIN_NETWORK_KINDS.SIGNET,
    },
  },
} satisfies Record<BuiltInBitcoinChainId, { name: string; settings: BitcoinChainSettings }>

export function createBuiltInBitcoinChains(): readonly BitcoinChainRecord[] {
  return Object.entries(BITCOIN_BUILT_IN_CHAINS).map(([id, { name, settings }]) => ({
    family: BITCOIN_FAMILY,
    id,
    name,
    settings: { ...settings },
  }))
}

/**
 * A user-added network to fill in. It has no id yet: adding it reads the id from its Esplora's
 * genesis block (`ChainsService.addChain`).
 */
export function createCustomBitcoinChainRecord(name: string): ChainDraftOf<typeof BITCOIN_FAMILY> {
  return {
    family: BITCOIN_FAMILY,
    name,
    settings: { esploraUrl: '', network: BITCOIN_NETWORK_KINDS.REGTEST },
  }
}
