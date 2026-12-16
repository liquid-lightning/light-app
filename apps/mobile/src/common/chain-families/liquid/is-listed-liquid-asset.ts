import type { PortfolioAsset } from '@repo/wallet-core'

/** Only a registry entry (or the native asset) makes a Liquid asset's decimals and symbol trustworthy. */
export function isListedLiquidAsset(asset: PortfolioAsset<'liquid'>) {
  return asset.isNative || asset.details.verified
}
