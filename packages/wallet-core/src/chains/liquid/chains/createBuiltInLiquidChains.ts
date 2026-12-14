import {
  type BuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from '../domain/LiquidChain'
import {
  LIQUID_CHAIN_GROUP_ID,
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
  type LiquidChainSettings,
} from './LiquidChainRecord'

/** The networks every wallet has and cannot remove; a regtest is added like any custom one. */
const LIQUID_BUILT_IN_CHAINS = {
  [LIQUID_MAINNET_CHAIN_ID]: {
    name: 'Liquid',
    settings: {
      backend: { url: 'https://blockstream.info/liquid/api' },
      explorerUrl: 'https://blockstream.info/liquid/',
      network: LIQUID_NETWORK_KINDS.MAINNET,
    },
  },
  [LIQUID_TESTNET_CHAIN_ID]: {
    name: 'Liquid Testnet',
    settings: {
      backend: {
        url: 'https://waterfalls.liquidwebwallet.org/liquidtestnet/api',
        waterfalls: true,
      },
      explorerUrl: 'https://blockstream.info/liquidtestnet/',
      network: LIQUID_NETWORK_KINDS.TESTNET,
    },
  },
} satisfies Record<BuiltInLiquidChainId, { name: string; settings: LiquidChainSettings }>

export function createBuiltInLiquidChains(): readonly LiquidChainRecord[] {
  return Object.entries(LIQUID_BUILT_IN_CHAINS).map(([id, { name, settings }]) => ({
    chainGroupId: LIQUID_CHAIN_GROUP_ID,
    id,
    name,
    settings: { ...settings, backend: { ...settings.backend } },
  }))
}

/**
 * A user-added network to fill in. It has no id yet: adding it reads the id from its backend's
 * genesis block (`ChainsService.addChain`).
 */
export function createCustomLiquidChainRecord(name: string): Omit<LiquidChainRecord, 'id'> {
  return {
    chainGroupId: LIQUID_CHAIN_GROUP_ID,
    name,
    settings: {
      network: LIQUID_NETWORK_KINDS.REGTEST,
      backend: { url: '' },
    },
  }
}
