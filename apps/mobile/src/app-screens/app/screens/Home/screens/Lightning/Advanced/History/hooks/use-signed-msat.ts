import {
  type MsatDisplayAsset,
  useMsatFormat,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'

/**
 * A signed node amount as light-app shows it: "+1 234 sats" gained, "−1 234 sats"
 * spent, no sign for a move between the node's own wallets.
 */
export function useSignedMsat() {
  const { format } = useMsatFormat()

  return ({ msat, transfer }: { msat: bigint; transfer: boolean }, asset: MsatDisplayAsset) => {
    const sign = (() => {
      if (transfer) return undefined

      return msat < 0n ? 'out' : 'in'
    })()

    return format((msat < 0n ? -msat : msat).toString(), asset, { sign })
  }
}
