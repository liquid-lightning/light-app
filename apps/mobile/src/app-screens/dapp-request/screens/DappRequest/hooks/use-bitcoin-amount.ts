import { BITCOIN_NATIVE_ASSET, type ConfirmationRequest } from '@repo/wallet-core'

import { useFormatUnits } from '@/common/use-format-units'

/** How a Bitcoin confirmation on `chain` shows an amount in sats: in BTC, as people read bitcoin. */
export function useBitcoinAmount(chain: ConfirmationRequest['chain']) {
  const formatUnits = useFormatUnits()

  /** `−`/`+` first when `signed`. */
  const amount = (sats: string, signed = false) => {
    const isNegative = sats.startsWith('-')
    const magnitude = isNegative ? sats.slice(1) : sats
    const sign = signed ? (isNegative ? '−' : '+') : ''

    return `${sign}${formatUnits(magnitude, BITCOIN_NATIVE_ASSET.decimals)}`
  }

  return {
    /** The coin's id on the request's network, which its icon is drawn from. */
    assetId: chain === undefined ? BITCOIN_NATIVE_ASSET.symbol : `${chain.id}/slip44:0`,
    amount,
    amountWithLabel: (sats: string) => `${amount(sats)} ${BITCOIN_NATIVE_ASSET.symbol}`,
  }
}
