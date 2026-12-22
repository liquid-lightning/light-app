import { formatUnits } from '@repo/wallet-core'

import { useFormatUnits } from '@/common/use-format-units'
import { HIDDEN_AMOUNT, hiddenAmountsStore } from '@/store/modules/hidden-amounts'

type Options = {
  /**
   * A whole this amount is a part of, in the same base units: the amount reads with at least
   * as many decimals as the whole does ("0.0040" beside "0.0165"), so the parts line up.
   */
  minimumFractionOf?: string
}

/** How many decimals an amount shows in whole units, trailing zeros dropped. */
const fractionDigitsOf = (amount: string, decimals: number) =>
  formatUnits(amount, decimals).split('.')[1]?.length ?? 0

/** Formats a balance in whole units, masked while amounts are hidden. */
export function useFormatAmount() {
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const formatLocalized = useFormatUnits()

  return (amountSats: string, decimals: number, { minimumFractionOf }: Options = {}) => {
    if (isHidden) return HIDDEN_AMOUNT

    const formatted = formatLocalized(amountSats, decimals)
    if (minimumFractionOf === undefined) return formatted

    const missing =
      fractionDigitsOf(minimumFractionOf, decimals) - fractionDigitsOf(amountSats, decimals)
    if (missing <= 0) return formatted

    // The localized separator is the one character between the digits a formatted amount ends
    // in; a whole number has none yet.
    const hasFraction = fractionDigitsOf(amountSats, decimals) > 0
    const separator = formatLocalized('1', 1).replace(/\d/gu, '')

    return `${formatted}${hasFraction ? '' : separator}${'0'.repeat(missing)}`
  }
}
