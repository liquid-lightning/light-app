import { bip122ChainIdFromGenesisHash } from '@repo/wallet-rpc'

import type { ChainId } from './ChainRecord'
import { ChainSettingsError } from './errors'

/** Esplora HTTP API: the hash of the block at height 0, the genesis block. */
const GENESIS_BLOCK_HASH_PATH = '/block-height/0'
/** A Bitcoin block header is 80 bytes; an Elements one carries its block signature too. */
const BITCOIN_HEADER_HEX_LENGTH = 160

/** The genesis block of the bip122 chain a backend serves. */
export type Bip122Genesis = {
  /** The chain's CAIP-2 id (bip122 profile). */
  chainId: ChainId
  genesisHash: string
  /**
   * Whether the genesis header the backend serves is a Bitcoin one (an Elements chain shares the
   * namespace); null when the backend does not serve it. Rejects when the backend is unreachable.
   */
  isBitcoinHeader: () => Promise<boolean | null>
}

/**
 * The genesis block of the chain an Esplora-style backend serves, its paths fetched through
 * `fetchPath`. Rejects with a `ChainSettingsError` (`backend-unreachable`) when the backend does
 * not tell (unreachable, or not an Esplora server).
 */
export async function readBip122Genesis(
  fetchPath: (path: string) => Promise<Response>,
  backendUrl: string,
): Promise<Bip122Genesis> {
  let genesisHash = ''
  let chainId: ChainId | null = null
  let cause: unknown

  try {
    const response = await fetchPath(GENESIS_BLOCK_HASH_PATH)

    if (response.ok) {
      genesisHash = (await response.text()).trim().toLowerCase()
      chainId = bip122ChainIdFromGenesisHash(genesisHash)
    }
  } catch (error) {
    cause = error
  }

  if (!chainId) {
    throw new ChainSettingsError(
      'backend-unreachable',
      `The backend at ${backendUrl} did not tell which network it serves.`,
      cause === undefined ? {} : { cause },
    )
  }

  return {
    chainId,
    genesisHash,
    async isBitcoinHeader() {
      const response = await fetchPath(`/block/${genesisHash}/header`)

      return response.ok
        ? (await response.text()).trim().length === BITCOIN_HEADER_HEX_LENGTH
        : null
    },
  }
}
