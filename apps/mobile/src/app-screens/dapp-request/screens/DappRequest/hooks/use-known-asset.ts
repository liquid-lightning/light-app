import type { AssetId, ConfirmationRequest } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { copiesKnownAsset } from '@/common/chain-families'
import { useFormatUnits } from '@/common/use-format-units'
import { liquidAssetId } from '@/helpers/caip'

/** The assets a confirmation names, by id; an id missing here is unlisted. */
type KnownAssets = Readonly<Record<string, { decimals: number; ticker: string }>>

/** An asset as a dapp confirmation shows it. */
export type ShownAsset = {
  /** Its hex id. */
  id: string
  /** Its id on the request's network, which its icon is drawn from. */
  assetId: AssetId
  ticker: string | undefined
  /** The ticker, or the shortened id when unlisted. */
  label: string
  /** Why to look twice at the asset: nothing names it, or it bears a known asset's ticker. */
  warning: string | undefined
  /** `units` in whole units; raw units when unlisted. `−`/`+` first when `signed`. */
  amount: (units: string, signed?: boolean) => string
  /** The amount with its ticker, or with the shortened id when unlisted. */
  amountWithLabel: (units: string) => string
}

/**
 * Names the assets of a dapp confirmation. Unlisted assets show raw units
 * and their shortened id, so an amount is never scaled by a guess.
 */
export function useKnownAsset(assets: KnownAssets, chain: ConfirmationRequest['chain']) {
  const { t } = useTranslation()
  const formatUnits = useFormatUnits()

  return (id: string): ShownAsset => {
    const known = assets[id]
    const assetId = chain === undefined ? id : liquidAssetId(chain.id, id)
    const label = known?.ticker ?? `${id.slice(0, 4)}…${id.slice(-4)}`

    const amount = (units: string, signed = false) => {
      const isNegative = units.startsWith('-')
      const text = formatUnits(isNegative ? units.slice(1) : units, known?.decimals ?? 0)

      if (!signed) return text

      return `${isNegative ? '−' : '+'}${text}`
    }

    const warning = (() => {
      if (known === undefined) return t('Unknown asset, raw units')

      return copiesKnownAsset('liquid', assetId, known.ticker)
        ? t('Same ticker, different asset')
        : undefined
    })()

    return {
      id,
      assetId,
      ticker: known?.ticker,
      label,
      warning,
      amount,
      amountWithLabel: units =>
        known === undefined ? `${amount(units)} · ${label}` : `${amount(units)} ${known.ticker}`,
    }
  }
}
