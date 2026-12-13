import type { LiquidChainId } from './LiquidChain'

export const LIQUID_NATIVE_ASSET = {
  decimals: 8,
  name: 'Liquid Bitcoin',
  symbol: 'L-BTC',
} as const

export type LiquidAssetMetadata = {
  isNative: boolean
  issuerDomain: string | null
  verified: boolean
}

/** Narrows `PortfolioAsset.metadata`, which a Liquid chain fills with `LiquidAssetMetadata`. */
export function isLiquidAssetMetadata(value: unknown): value is LiquidAssetMetadata {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isNative' in value &&
    typeof value.isNative === 'boolean' &&
    'verified' in value &&
    typeof value.verified === 'boolean' &&
    'issuerDomain' in value &&
    (value.issuerDomain === null || typeof value.issuerDomain === 'string')
  )
}

export type LiquidAssetId = `${LiquidChainId}/elip144:${string}`

export type ParsedLiquidAssetId = {
  assetId: LiquidAssetId
  chainId: LiquidChainId
  rawAssetId: string
}
