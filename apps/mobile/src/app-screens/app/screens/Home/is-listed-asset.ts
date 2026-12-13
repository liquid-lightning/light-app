import { isLiquidAssetMetadata, type PortfolioAsset } from '@repo/wallet-core'

/** Only a registry entry (or the native asset) makes an asset's decimals and symbol trustworthy. */
export function isListedAsset(asset: PortfolioAsset) {
  return asset.isNative || (isLiquidAssetMetadata(asset.metadata) && asset.metadata.verified)
}
