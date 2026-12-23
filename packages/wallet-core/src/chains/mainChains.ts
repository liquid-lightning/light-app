import { BITCOIN_MAINNET_CHAIN_ID, LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'

import type { ChainId } from './ChainRecord'

const MAIN_CHAIN_IDS: readonly ChainId[] = [BITCOIN_MAINNET_CHAIN_ID, LIQUID_MAINNET_CHAIN_ID]

/**
 * Whether the network's coins have no value: every network but the families' main ones. Judged
 * by the id, which is read from the genesis block, never by what the network's settings claim.
 */
export const isTestChain = (chainId: ChainId): boolean => !MAIN_CHAIN_IDS.includes(chainId)
