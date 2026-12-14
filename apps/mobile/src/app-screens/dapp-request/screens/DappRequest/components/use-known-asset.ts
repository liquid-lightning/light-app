import { useTranslation } from 'react-i18next'

import { useFormatUnits } from '@/helpers/use-format-units'

/** The assets a confirmation names, by id; an id missing here is unlisted. */
type KnownAssets = Readonly<Record<string, { decimals: number; ticker: string }>>

/** An asset as a dapp confirmation shows it. */
export type ShownAsset = {
  id: string
  ticker: string | undefined
  /** The ticker, or the shortened id when unlisted. */
  label: string
  /** Why the asset reads oddly, when it does. */
  note: string | undefined
  /** `units` in whole units; raw units when unlisted. `−`/`+` first when `signed`. */
  amount: (units: string, signed?: boolean) => string
  /** The amount with its ticker, or with the shortened id when unlisted. */
  amountWithLabel: (units: string) => string
}

/**
 * Names the assets of a dapp confirmation. Unlisted assets show raw units
 * and their shortened id, so an amount is never scaled by a guess.
 */
export function useKnownAsset(assets: KnownAssets) {
  const { t } = useTranslation()
  const formatUnits = useFormatUnits()

  return (id: string): ShownAsset => {
    const known = assets[id]
    const label = known?.ticker ?? `${id.slice(0, 4)}…${id.slice(-4)}`

    const amount = (units: string, signed = false) => {
      const isNegative = units.startsWith('-')
      const text = formatUnits(isNegative ? units.slice(1) : units, known?.decimals ?? 0)

      if (!signed) return text

      return `${isNegative ? '−' : '+'}${text}`
    }

    return {
      id,
      ticker: known?.ticker,
      label,
      note: known === undefined ? t('Unknown asset, raw units') : undefined,
      amount,
      amountWithLabel: units =>
        known === undefined ? `${amount(units)} · ${label}` : `${amount(units)} ${known.ticker}`,
    }
  }
}
