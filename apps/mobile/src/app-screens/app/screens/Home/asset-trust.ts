import type { Holding } from '@repo/wallet-core'

import { isKnownAsset, isKnownSymbol, isListedAsset } from '@/common/chain-families'

import { positionOf } from './holdings'

/**
 * What vouches for an asset: the app's own list (or the network, whose coin it is), only the
 * family's registry, or nothing. Null for an asset only the node holds: the registry was not
 * asked, so nothing is claimed either way.
 */
export type AssetTrust = 'known' | 'listed' | 'unlisted' | null

export function trustOf(holding: Holding): AssetTrust {
  if (holding.isNative || isKnownAsset(holding.family, holding.assetId)) return 'known'

  const onchain = positionOf(holding, 'onchain')

  if (!onchain) return null

  return isListedAsset(onchain.asset) ? 'listed' : 'unlisted'
}

/** Whether the asset bears the ticker of a known one without being it. */
export function copiesKnownSymbol(holding: Holding) {
  return trustOf(holding) !== 'known' && isKnownSymbol(holding.symbol)
}
