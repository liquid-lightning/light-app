import type { AssetId, WalletScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { isListedAsset } from '@/common/chain-families'
import { useFormatUnits } from '@/common/use-format-units'
import { assetReference } from '@/helpers/caip'
import { shortId } from '@/helpers/formatters'

/**
 * Amounts in an account's activity on a network, named by the wallet's own
 * entries of its holdings there. Activity is never masked: only balances honour
 * the hidden-amounts toggle.
 */
export function useActivityAmounts(scope: WalletScope) {
  const holdings = useQuery(walletQueries.holdings(useWalletSelection()))
  const formatUnits = useFormatUnits()
  const assets = (holdings.data?.assets ?? []).flatMap(holding => {
    const onchain = holding.chainId === scope.chainId && positionOf(holding, 'onchain')

    return onchain ? [onchain.asset] : []
  })
  const nativeAsset = assets.find(asset => asset.isNative)

  const listedAsset = (assetId: AssetId) =>
    assets.find(asset => asset.assetId === assetId && isListedAsset(asset))

  /** `+`/`−` when `signed`; raw units and the truncated asset id for an unlisted asset. */
  const formatAmount = (amount: string, assetId: AssetId, signed: boolean) => {
    const isNegative = amount.startsWith('-')
    const magnitude = isNegative ? amount.slice(1) : amount
    const sign = signed ? (isNegative ? '−' : '+') : ''
    const asset = listedAsset(assetId)

    if (asset) return `${sign}${formatUnits(magnitude, asset.decimals)} ${asset.symbol}`

    return `${sign}${formatUnits(magnitude, 0)} ${shortId(assetReference(assetId), 4)}`
  }

  return {
    nativeAsset,
    isListed: (assetId: AssetId) => listedAsset(assetId) !== undefined,
    formatAmount,
  }
}
