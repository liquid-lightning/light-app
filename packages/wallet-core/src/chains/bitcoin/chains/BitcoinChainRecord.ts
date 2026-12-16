import {
  BITCOIN_MAINNET_CHAIN_ID,
  BITCOIN_REGTEST_CHAIN_ID,
  BITCOIN_SIGNET_CHAIN_ID,
  BITCOIN_TESTNET4_CHAIN_ID,
  BITCOIN_TESTNET_CHAIN_ID,
} from '@repo/wallet-rpc'
import { type ZodType, z } from 'zod'

import type { ChainId, ChainRecordOf } from '../../ChainRecord'

export const BITCOIN_FAMILY = 'bitcoin' as const

export const BITCOIN_NETWORK_KINDS = {
  MAINNET: 'mainnet',
  /** testnet3. */
  TESTNET: 'testnet',
  TESTNET4: 'testnet4',
  SIGNET: 'signet',
  REGTEST: 'regtest',
} as const

export type BitcoinNetworkKind = (typeof BITCOIN_NETWORK_KINDS)[keyof typeof BITCOIN_NETWORK_KINDS]

export type BitcoinChainSettings = {
  /** Which kind of network it is: its address prefix and coin type (0 on mainnet, else 1). */
  network: BitcoinNetworkKind
  /** The Esplora HTTP API the wallet scans, reads fees from and broadcasts through. */
  esploraUrl: string
  /** The block explorer whose `/tx/<txid>` pages show a transaction. */
  explorerUrl?: string
}

export type BitcoinChainRecord = ChainRecordOf<typeof BITCOIN_FAMILY>

/** A Bitcoin network's `settings`. */
export const bitcoinChainSettingsSchema: ZodType<BitcoinChainSettings> = z.object({
  esploraUrl: z.string().min(1),
  explorerUrl: z.string().min(1).optional(),
  network: z.enum([
    BITCOIN_NETWORK_KINDS.MAINNET,
    BITCOIN_NETWORK_KINDS.TESTNET,
    BITCOIN_NETWORK_KINDS.TESTNET4,
    BITCOIN_NETWORK_KINDS.SIGNET,
    BITCOIN_NETWORK_KINDS.REGTEST,
  ]),
})

/**
 * The networks the wallet knows, by genesis block. Every signet (BIP-325) shares one genesis block
 * whatever its challenge, so any signet, a custom one included, is the Signet network.
 */
const KNOWN_NETWORK_KINDS: Readonly<Record<ChainId, BitcoinNetworkKind>> = {
  [BITCOIN_MAINNET_CHAIN_ID]: BITCOIN_NETWORK_KINDS.MAINNET,
  [BITCOIN_REGTEST_CHAIN_ID]: BITCOIN_NETWORK_KINDS.REGTEST,
  [BITCOIN_SIGNET_CHAIN_ID]: BITCOIN_NETWORK_KINDS.SIGNET,
  [BITCOIN_TESTNET4_CHAIN_ID]: BITCOIN_NETWORK_KINDS.TESTNET4,
  [BITCOIN_TESTNET_CHAIN_ID]: BITCOIN_NETWORK_KINDS.TESTNET,
}

/** The kind of the Bitcoin network `chainId` names; undefined for a network the wallet does not know. */
export function bitcoinNetworkKindOf(chainId: ChainId): BitcoinNetworkKind | undefined {
  return KNOWN_NETWORK_KINDS[chainId]
}

/**
 * The networks every wallet has; a regtest, testnet or testnet4 is added by the person. A custom
 * signet cannot be added (it would be named as Signet): it is reached by editing the Signet
 * network's Esplora.
 */
export const BUILT_IN_BITCOIN_CHAIN_IDS = [
  BITCOIN_MAINNET_CHAIN_ID,
  BITCOIN_SIGNET_CHAIN_ID,
] as const

export type BuiltInBitcoinChainId = (typeof BUILT_IN_BITCOIN_CHAIN_IDS)[number]

export function isBuiltInBitcoinChainId(chainId: ChainId): chainId is BuiltInBitcoinChainId {
  return (BUILT_IN_BITCOIN_CHAIN_IDS as readonly ChainId[]).includes(chainId)
}

/** A custom network carries its kind, so its name alone never passes for another network. */
export function bitcoinChainLabel(chain: BitcoinChainRecord): string {
  return isBuiltInBitcoinChainId(chain.id)
    ? chain.name
    : `${chain.name} · ${chain.settings.network}`
}

/** The BIP-44 coin type of the network's accounts: 0 on mainnet, 1 on every test network. */
export function bitcoinCoinType(network: BitcoinNetworkKind): 0 | 1 {
  return network === BITCOIN_NETWORK_KINDS.MAINNET ? 0 : 1
}
