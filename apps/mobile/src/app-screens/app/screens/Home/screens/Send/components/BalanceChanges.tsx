import type { PortfolioAsset } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'

import { useShownAsset } from '../hooks/use-shown-asset'

type Props = {
  asset: PortfolioAsset
  /** The asset the network fee is paid in. */
  feeAsset: PortfolioAsset
  amountSats: string
  feeSats: string
  /** Names what each row pays for; without it, a row notes only an unlisted asset. */
  showsPurpose: boolean
}

/**
 * What the transfer takes from the balances: one row when the fee is paid in
 * the sent asset, else the payment and the fee apart.
 */
export function BalanceChanges({ asset, feeAsset, amountSats, feeSats, showsPurpose }: Props) {
  const { t } = useTranslation()
  const shown = useShownAsset()
  const amount = BigInt(amountSats)
  const fee = BigInt(feeSats)

  const changeOf = (changed: PortfolioAsset, units: bigint, purpose: string) => ({
    id: changed.rawAssetId,
    label: changed.symbol,
    note: showsPurpose ? purpose : undefined,
    amount: shown.signedAmount(changed, String(units)),
  })

  const changes =
    asset.rawAssetId === feeAsset.rawAssetId
      ? [changeOf(asset, -(amount + fee), t('Payment and fee'))]
      : [changeOf(asset, -amount, t('Payment')), changeOf(feeAsset, -fee, t('Network fee'))]

  return <AssetBalanceChanges changes={changes} />
}
