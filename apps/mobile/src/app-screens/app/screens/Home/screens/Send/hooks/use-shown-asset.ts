import type { PortfolioAsset } from '@repo/wallet-core'

import { useFormatUnits } from '@/app-screens/app/screens/Home/hooks/use-format-units'

/**
 * How a transfer names its assets. The extension's in-app send shows every
 * asset by its portfolio symbol and decimals, listed or not.
 */
export function useShownAsset() {
  const formatUnits = useFormatUnits()

  /** `amountSats` in whole units, `−`/`+` first. */
  const signedAmount = (asset: PortfolioAsset, amountSats: string) => {
    const isNegative = amountSats.startsWith('-')
    const magnitude = isNegative ? amountSats.slice(1) : amountSats

    return `${isNegative ? '−' : '+'}${formatUnits(magnitude, asset.decimals)}`
  }

  /** `amountSats` with the asset's symbol. */
  const amountWithLabel = (asset: PortfolioAsset, amountSats: string) =>
    `${formatUnits(amountSats, asset.decimals)} ${asset.symbol}`

  return { signedAmount, amountWithLabel }
}
