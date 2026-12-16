import type { PortfolioAsset } from '@repo/wallet-core'

import { useFormatUnits } from '@/common/use-format-units'

/**
 * How a transfer names its assets. The extension's in-app send shows every
 * asset by its portfolio symbol and decimals, listed or not.
 */
export function useShownAsset() {
  const formatUnits = useFormatUnits()

  /** `amount` (base units) in whole units, `−`/`+` first. */
  const signedAmount = (asset: PortfolioAsset, amount: string) => {
    const isNegative = amount.startsWith('-')
    const magnitude = isNegative ? amount.slice(1) : amount

    return `${isNegative ? '−' : '+'}${formatUnits(magnitude, asset.decimals)}`
  }

  /** `amount` (base units) with the asset's symbol. */
  const amountWithLabel = (asset: PortfolioAsset, amount: string) =>
    `${formatUnits(amount, asset.decimals)} ${asset.symbol}`

  return { signedAmount, amountWithLabel }
}
