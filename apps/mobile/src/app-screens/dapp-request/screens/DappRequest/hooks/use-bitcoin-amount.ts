import { BITCOIN_NATIVE_ASSET } from '@repo/wallet-core'

import { useFormatUnits } from '@/common/use-format-units'

/** How a Bitcoin confirmation shows an amount in sats: in BTC, as people read bitcoin. */
export function useBitcoinAmount() {
  const formatUnits = useFormatUnits()

  /** `−`/`+` first when `signed`. */
  const amount = (sats: string, signed = false) => {
    const isNegative = sats.startsWith('-')
    const magnitude = isNegative ? sats.slice(1) : sats
    const sign = signed ? (isNegative ? '−' : '+') : ''

    return `${sign}${formatUnits(magnitude, BITCOIN_NATIVE_ASSET.decimals)}`
  }

  return {
    amount,
    amountWithLabel: (sats: string) => `${amount(sats)} ${BITCOIN_NATIVE_ASSET.symbol}`,
  }
}
