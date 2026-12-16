import type { NodeTransactionLine } from '@repo/wallet-core'

import {
  type MsatDisplayAsset,
  useMsatFormat,
} from '@/app-screens/app/screens/Home/hooks/use-msat-format'

/**
 * A signed node amount as light-app shows it: "+1 234 sats" gained, "−1 234 sats"
 * spent, no sign for a move between the node's own wallets. `hideable` false
 * shows it while amounts are hidden, as activity rows do.
 */
export function useSignedMsat() {
  const { format } = useMsatFormat()

  return (
    { amount, transfer }: Pick<NodeTransactionLine, 'amount' | 'transfer'>,
    asset: MsatDisplayAsset,
    { hideable = true }: { hideable?: boolean } = {},
  ) => {
    const isOut = amount.startsWith('-')
    const sign = (() => {
      if (transfer) return undefined

      return isOut ? 'out' : 'in'
    })()

    return format(isOut ? amount.slice(1) : amount, asset, { hideable, sign })
  }
}
