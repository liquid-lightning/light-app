import type { NodeTransactionLine } from '@repo/wallet-core'

import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'

/**
 * A signed node amount as light-app shows it: "+1 234 sats" gained, "−1 234 sats"
 * spent, no sign for a move between the node's own wallets. It already happened,
 * so it shows while balances are hidden.
 */
export function useSignedMsat() {
  const { format } = useMsatFormat()

  return (
    { amount, transfer }: Pick<NodeTransactionLine, 'amount' | 'transfer'>,
    asset: MsatDisplayAsset,
  ) => {
    const isOut = amount.startsWith('-')
    const sign = (() => {
      if (transfer) return undefined

      return isOut ? 'out' : 'in'
    })()

    return format(isOut ? amount.slice(1) : amount, asset, { hideable: false, sign })
  }
}
