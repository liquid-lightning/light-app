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
    /** Without its unit, for a layout that sets it apart. */
    { bare = false } = {},
  ) => {
    const isOut = amount.startsWith('-')
    const sign = (() => {
      if (transfer) return undefined

      return isOut ? 'out' : 'in'
    })()

    return format(isOut ? amount.slice(1) : amount, asset, { bare, hideable: false, sign })
  }
}
