import { bytesToHex } from '@noble/hashes/utils.js'

import type { CryptoPort } from '../../../ports'
import {
  type BuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_NAMESPACE,
  LIQUID_REGTEST_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
  type LiquidChainId,
} from '../domain/LiquidChain'
import {
  LIQUID_CHAIN_GROUP_ID,
  LIQUID_NETWORK_KINDS,
  type LiquidChainBackend,
  type LiquidChainRecord,
  type LiquidChainSettings,
  type LiquidNetworkKind,
} from './LiquidChainRecord'

/** Loopback: a regtest node on the device itself (a simulator's host, a test machine). */
export const LIQUID_DEFAULT_REGTEST_BACKEND_URL = 'http://127.0.0.1:3000'

const LIQUID_DEFAULT_BACKENDS = {
  [LIQUID_MAINNET_CHAIN_ID]: { url: 'https://blockstream.info/liquid/api' },
  [LIQUID_TESTNET_CHAIN_ID]: {
    url: 'https://waterfalls.liquidwebwallet.org/liquidtestnet/api',
    waterfalls: true,
  },
  [LIQUID_REGTEST_CHAIN_ID]: { url: LIQUID_DEFAULT_REGTEST_BACKEND_URL },
} satisfies Record<BuiltInLiquidChainId, LiquidChainBackend>

const LIQUID_DEFAULT_EXPLORER_URLS = {
  [LIQUID_MAINNET_CHAIN_ID]: 'https://blockstream.info/liquid/',
  [LIQUID_TESTNET_CHAIN_ID]: 'https://blockstream.info/liquidtestnet/',
} as const satisfies Partial<Record<BuiltInLiquidChainId, string>>

const LIQUID_BUILT_IN_NETWORKS = {
  [LIQUID_MAINNET_CHAIN_ID]: LIQUID_NETWORK_KINDS.MAINNET,
  [LIQUID_TESTNET_CHAIN_ID]: LIQUID_NETWORK_KINDS.TESTNET,
  [LIQUID_REGTEST_CHAIN_ID]: LIQUID_NETWORK_KINDS.REGTEST,
} as const satisfies Record<BuiltInLiquidChainId, LiquidNetworkKind>

export type BuiltInLiquidChainsOptions = {
  /**
   * The built-in regtest chain's Esplora URL. On a phone, loopback is the phone itself, so a
   * regtest node on a development machine needs that machine's address here.
   */
  regtestBackendUrl?: string
}

export function createBuiltInLiquidChains({
  regtestBackendUrl = LIQUID_DEFAULT_REGTEST_BACKEND_URL,
}: BuiltInLiquidChainsOptions = {}): readonly LiquidChainRecord[] {
  return [
    createLiquidChainRecord({
      id: LIQUID_MAINNET_CHAIN_ID,
      name: 'Liquid',
    }),
    createLiquidChainRecord({
      id: LIQUID_TESTNET_CHAIN_ID,
      name: 'Liquid Testnet',
    }),
    createLiquidChainRecord({
      backend: { url: regtestBackendUrl },
      id: LIQUID_REGTEST_CHAIN_ID,
      name: 'Local regtest',
    }),
  ]
}

export function createLiquidChainRecord(input: {
  backend?: LiquidChainBackend
  explorerUrl?: string
  id: LiquidChainId
  name: string
  network?: LiquidNetworkKind
  policyAsset?: string
}): LiquidChainRecord {
  const explorerUrl =
    input.explorerUrl ?? (LIQUID_DEFAULT_EXPLORER_URLS as Partial<Record<string, string>>)[input.id]

  const settings: LiquidChainSettings = {
    network: input.network ?? createDefaultLiquidNetwork(input.id),
    backend: input.backend ?? createDefaultLiquidChainBackend(input.id),
    ...(explorerUrl ? { explorerUrl } : {}),
    ...(input.policyAsset ? { policyAsset: input.policyAsset } : {}),
  }

  return {
    chainGroupId: LIQUID_CHAIN_GROUP_ID,
    id: input.id,
    name: input.name,
    settings,
  }
}

function createDefaultLiquidNetwork(chainId: LiquidChainId): LiquidNetworkKind {
  return LIQUID_BUILT_IN_NETWORKS[chainId as BuiltInLiquidChainId] ?? LIQUID_NETWORK_KINDS.REGTEST
}

function createDefaultLiquidChainBackend(chainId: LiquidChainId): LiquidChainBackend {
  const backend = LIQUID_DEFAULT_BACKENDS[chainId as BuiltInLiquidChainId]

  if (!backend) {
    throw new Error('Custom networks need backend settings.')
  }

  return { ...backend }
}

export type LiquidChainIdRandom = Pick<CryptoPort, 'getRandomValues'>

export function createCustomLiquidChainRecord(
  random: LiquidChainIdRandom,
  name: string,
): LiquidChainRecord {
  return {
    chainGroupId: LIQUID_CHAIN_GROUP_ID,
    id: generateCustomLiquidChainId(random),
    name,
    settings: {
      network: LIQUID_NETWORK_KINDS.REGTEST,
      backend: { url: LIQUID_DEFAULT_REGTEST_BACKEND_URL },
    },
  }
}

export function generateCustomLiquidChainId(random: LiquidChainIdRandom): LiquidChainId {
  return `${LIQUID_NAMESPACE}:${bytesToHex(random.getRandomValues(new Uint8Array(16)))}`
}
