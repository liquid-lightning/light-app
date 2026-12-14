import { liquidChainIdFromGenesisHash } from '@repo/wallet-rpc'

import type { Http } from '../../../ports'
import type { ChainGroup } from '../../ChainGroup'
import { ChainSettingsError } from '../../errors'
import { fetchLiquidBackend } from '../adapters/esplora/fetchLiquidBackend'
import { parseLiquidChainBackend, parseLiquidChainDraft } from './LiquidChainRecord'

/** Esplora HTTP API: the hash of the block at height 0, the genesis block. */
const GENESIS_BLOCK_HASH_PATH = '/block-height/0'

/**
 * The CAIP-2 id (bip122 profile) of the network a Liquid chain's backend serves, read from its
 * genesis block. An edit that keeps the backend URL keeps the id without asking the backend.
 */
export function createLiquidChainIdentifier(http: Http): ChainGroup['identifyChain'] {
  return async (chain, previous) => {
    const { backend } = parseLiquidChainDraft(chain).settings

    if (previous && parseLiquidChainBackend(previous.settings)?.url === backend.url) {
      return previous.id
    }

    let chainId: string | null = null
    let cause: unknown

    try {
      const response = await fetchLiquidBackend(http, backend, GENESIS_BLOCK_HASH_PATH)

      if (response.ok) chainId = liquidChainIdFromGenesisHash(await response.text())
    } catch (error) {
      cause = error
    }

    if (!chainId) {
      throw new ChainSettingsError(
        'backend-unreachable',
        `The backend at ${backend.url} did not tell which network it serves.`,
        cause === undefined ? {} : { cause },
      )
    }

    return chainId
  }
}
