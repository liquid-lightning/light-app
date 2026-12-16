import type { AssetId, ChainId } from '@repo/wallet-core'

/** The chain of a CAIP-19 asset id (`<chainId>/<namespace>:<reference>`). */
export function assetChainId(assetId: AssetId): ChainId {
  return assetId.slice(0, assetId.indexOf('/'))
}

/**
 * The reference of a CAIP-19 asset id (`<chainId>/<namespace>:<reference>`): the asset's own id on
 * its chain, as people copy and compare it (a Liquid asset's hex id).
 */
export function assetReference(assetId: AssetId) {
  return assetId.slice(assetId.lastIndexOf(':') + 1)
}
