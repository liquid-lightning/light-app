import type { ActivityEntry } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useFormatUnits } from '@/app-screens/app/screens/Home/hooks/use-format-units'
import { isListedAsset } from '@/app-screens/app/screens/Home/is-listed-asset'

/**
 * Amounts in activity, named by the portfolio's assets. Activity is never
 * masked: only balances honour the hidden-amounts toggle.
 */
export function useActivityAmounts() {
  const { scope } = useHome()
  const portfolio = useQuery(walletQueries.portfolio(scope))
  const formatUnits = useFormatUnits()
  const assets = portfolio.data?.data?.assets ?? []
  const nativeAsset = assets.find(asset => asset.isNative)

  const listedAsset = (rawAssetId: string) =>
    assets.find(asset => asset.rawAssetId === rawAssetId && isListedAsset(asset))

  /** `+`/`−` when `signed`; raw units and the truncated asset id for an unlisted asset. */
  const formatAmount = (amountSats: string, rawAssetId: string, signed: boolean) => {
    const isNegative = amountSats.startsWith('-')
    const magnitude = isNegative ? amountSats.slice(1) : amountSats
    const sign = signed ? (isNegative ? '−' : '+') : ''
    const asset = listedAsset(rawAssetId)

    if (asset) return `${sign}${formatUnits(magnitude, asset.decimals)} ${asset.symbol}`

    return `${sign}${formatUnits(magnitude, 0)} ${rawAssetId.slice(0, 4)}…${rawAssetId.slice(-4)}`
  }

  return {
    nativeAsset,
    isListed: (rawAssetId: string) => listedAsset(rawAssetId) !== undefined,
    formatAmount,
    /** The change an entry is summarised by: its first token, else its first change. */
    primaryChange: (entry: ActivityEntry) =>
      entry.changes.find(change => change.rawAssetId !== nativeAsset?.rawAssetId) ??
      entry.changes[0],
  }
}
