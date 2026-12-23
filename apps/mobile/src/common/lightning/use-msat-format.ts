import type { LightningAsset, Msat } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import {
  amountInputScale,
  type MsatAsset,
  msatDisplayUnits,
  msatInputText,
  parseMsat,
} from '@/common/lightning/msat-units'
import { useFormatUnits } from '@/common/use-format-units'
import { displayUnitStore } from '@/store/modules/display-unit'
import { HIDDEN_AMOUNT, hiddenAmountsStore } from '@/store/modules/hidden-amounts'

/** What showing an amount needs to know of its asset. */
export type MsatDisplayAsset = MsatAsset & Pick<LightningAsset, 'symbol'>

/** light-app shows an amount the node does not report as a dash. */
export const UNKNOWN_AMOUNT = '—'

type FormatOptions = {
  /** Keeps sub-sat precision, for fees. */
  full?: boolean
  /**
   * False shows it even while balances are hidden: what the user is about to confirm, and what
   * already happened. Only what there is, and what can move of it, hides.
   */
  hideable?: boolean
  /** Without its unit, where the page already names it. */
  bare?: boolean
  /** `in` reads "+1 234 sats" (gained), `out` "−1 234 sats" (spent); none: unsigned. */
  sign?: 'in' | 'out'
}

/**
 * Lightning amounts (msat strings) in the display unit the user picked:
 * the native asset in whole coins or sats, an issued asset in its whole units.
 * Shown amounts are grouped with the language's separators, balances masked while
 * the user hides them; amount fields read and prefill in the same unit.
 */
export function useMsatFormat() {
  const { t } = useTranslation()
  const unit = displayUnitStore.useStore(state => state.unit)
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const formatUnits = useFormatUnits()

  /** The unit an amount of `asset` reads in, for an amount field's label. */
  const unitLabel = (asset: MsatDisplayAsset) => {
    return !asset.isNative || unit === 'coin' ? asset.symbol : t('sats')
  }

  /**
   * `msat` with its unit ("1 234 sats", "0.5 USDt"), signed when `sign` says
   * which way it moved. Null (not reported) shows a dash.
   */
  const format = (
    msat: Msat | null,
    asset: MsatDisplayAsset,
    { full = false, hideable = true, bare = false, sign }: FormatOptions = {},
  ) => {
    if (isHidden && hideable) return HIDDEN_AMOUNT
    if (msat === null) return UNKNOWN_AMOUNT

    const { amount: units, decimals } = msatDisplayUnits(msat, asset, unit, full)
    const amount = formatUnits(units, decimals)

    const unsigned = (() => {
      if (bare) return amount
      if (asset.isNative && unit === 'sat') return t('{{amount}} sats', { amount })

      return t('{{amount}} {{symbol}}', { amount, symbol: asset.symbol })
    })()

    if (sign === undefined) return unsigned

    return `${sign === 'in' ? '+' : '−'}${unsigned}`
  }

  return {
    unit,
    isHidden,
    unitLabel,
    format,
    /** How many decimals an amount field of `asset` takes in the display unit. */
    inputDecimals: (asset: MsatAsset) => amountInputScale(asset, unit).decimals,
    /** An amount typed in the display unit as msat; null when it does not read as one. */
    parse: (input: string, asset: MsatAsset) => parseMsat(input, asset, unit),
    /** `msat` as an amount field holds it, to prefill one (Send max). */
    toInputText: (msat: Msat, asset: MsatAsset) => msatInputText(msat, asset, unit),
  }
}
