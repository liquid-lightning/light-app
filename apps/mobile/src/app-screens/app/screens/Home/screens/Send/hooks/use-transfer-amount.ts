import type { PortfolioAsset } from '@repo/wallet-core'

import { baseUnitsToMsat } from '@/common/lightning/msat-units'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

/**
 * A wallet asset's amounts (base units) in a transfer, in the display unit the user picked. Never
 * masked: what is about to leave has to be read before it is confirmed.
 */
export function useTransferAmount() {
  const { format, unitLabel } = useMsatFormat()

  const displayOf = ({ decimals, isNative, symbol }: PortfolioAsset) => ({
    isNative,
    precision: decimals,
    symbol,
  })

  return {
    /** The number and its unit apart, for a page's head. */
    parts: (asset: PortfolioAsset, amount: string) => ({
      value: format(baseUnitsToMsat(amount), displayOf(asset), { bare: true, hideable: false }),
      unit: unitLabel(displayOf(asset)),
    }),
    /** "25 USDt". */
    text: (asset: PortfolioAsset, amount: string) =>
      format(baseUnitsToMsat(amount), displayOf(asset), { hideable: false }),
  }
}
