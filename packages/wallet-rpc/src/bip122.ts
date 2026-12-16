/** The CAIP-2 namespace of Bitcoin and of the chains forked from it (Liquid, Elements). */
export const BIP122_NAMESPACE = 'bip122'

/**
 * bip122 CAIP-2 profile: "a 32-character prefix from the hash of the genesis block of a given
 * chain, in lowercase hex".
 */
const BIP122_CHAIN_REFERENCE_LENGTH = 32
const BLOCK_HASH_PATTERN = /^[0-9a-f]{64}$/u

/** The CAIP-2 id of the chain whose genesis block has `genesisHash`; null if not a block hash. */
export function bip122ChainIdFromGenesisHash(genesisHash: string): string | null {
  const hash = genesisHash.trim().toLowerCase()

  return BLOCK_HASH_PATTERN.test(hash)
    ? `${BIP122_NAMESPACE}:${hash.slice(0, BIP122_CHAIN_REFERENCE_LENGTH)}`
    : null
}
