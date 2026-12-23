import type { AssetId, WalletScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { isListedAsset } from '@/common/chain-families'
import { useFormatUnits } from '@/common/use-format-units'
import { assetReference } from '@/helpers/caip'
import { shortId } from '@/helpers/formatters'
import { displayUnitStore } from '@/store/modules/display-unit'

/**
 * Amounts in an account's activity on a network, named by the wallet's own
 * entries of its holdings there, the native coin in the display unit. Activity is
 * never masked: only balances honour the hidden-amounts toggle.
 */
export function useActivityAmounts(scope: WalletScope) {
  const { t } = useTranslation()
  const unit = displayUnitStore.useStore(state => state.unit)
  const holdings = useQuery(walletQueries.holdings(useWalletSelection()))
  const formatUnits = useFormatUnits()
  const assets = (holdings.data?.assets ?? []).flatMap(holding => {
    const onchain = holding.chainId === scope.chainId && positionOf(holding, 'onchain')

    return onchain ? [onchain.asset] : []
  })
  const nativeAsset = assets.find(asset => asset.isNative)

  const listedAsset = (assetId: AssetId) =>
    assets.find(asset => asset.assetId === assetId && isListedAsset(asset))

  /**
   * The number (`+`/`−` when `signed`) and its unit apart, for a layout that sets them in
   * different type: raw units and the truncated asset id for an unlisted asset.
   */
  const amountParts = (amount: string, assetId: AssetId, signed: boolean) => {
    const isNegative = amount.startsWith('-')
    const magnitude = isNegative ? amount.slice(1) : amount
    const sign = signed ? (isNegative ? '−' : '+') : ''
    const asset = listedAsset(assetId)

    // A native coin's base units are its sats.
    if (asset?.isNative && unit === 'sat') {
      return { value: `${sign}${formatUnits(magnitude, 0)}`, unit: t('sats') }
    }

    if (asset) {
      return { value: `${sign}${formatUnits(magnitude, asset.decimals)}`, unit: asset.symbol }
    }

    return {
      value: `${sign}${formatUnits(magnitude, 0)}`,
      unit: shortId(assetReference(assetId), 4),
    }
  }

  /** `+`/`−` when `signed`; raw units and the truncated asset id for an unlisted asset. */
  const formatAmount = (amount: string, assetId: AssetId, signed: boolean) => {
    const { value, unit } = amountParts(amount, assetId, signed)

    return `${value} ${unit}`
  }

  return {
    nativeAsset,
    isListed: (assetId: AssetId) => listedAsset(assetId) !== undefined,
    amountParts,
    formatAmount,
  }
}
