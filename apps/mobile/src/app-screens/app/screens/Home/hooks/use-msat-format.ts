import type { LightningAsset, Msat } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import {
  amountInputScale,
  type MsatAsset,
  msatDisplayUnits,
  msatInputText,
  parseMsat,
} from '@/app-screens/app/screens/Home/msat-units'
import { useFormatUnits } from '@/common/use-format-units'
import { HIDDEN_AMOUNT, hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { lightningDisplayUnitStore } from '@/store/modules/lightning-display-unit'

/** What showing an amount needs to know of its asset. */
export type MsatDisplayAsset = MsatAsset & Pick<LightningAsset, 'symbol'>

/** light-app shows an amount the node does not report as a dash. */
export const UNKNOWN_AMOUNT = '—'

type FormatOptions = {
  /** Keeps sub-sat precision, for fees. */
  full?: boolean
  /** False shows it even while amounts are hidden: activity, which the wallet never masks. */
  hideable?: boolean
  /** `in` reads "+1 234 sats" (gained), `out` "−1 234 sats" (spent); none: unsigned. */
  sign?: 'in' | 'out'
}

/**
 * Lightning amounts (msat strings) in the display unit the user picked:
 * the native asset in sats, msat or whole coins, an issued asset in its whole units.
 * Shown amounts are grouped with the language's separators and masked while
 * amounts are hidden; amount fields read and prefill in the same unit.
 */
export function useMsatFormat() {
  const { t } = useTranslation()
  const unit = lightningDisplayUnitStore.useStore(state => state.unit)
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const formatUnits = useFormatUnits()

  /** The unit an amount of `asset` reads in, for an amount field's label. */
  const unitLabel = (asset: MsatDisplayAsset) => {
    if (!asset.isNative || unit === 'btc') return asset.symbol

    return unit === 'sat' ? t('sats') : t('msat')
  }

  /**
   * `msat` with its unit ("1 234 sats", "0.5 USDt"), signed when `sign` says
   * which way it moved. Null (not reported) shows a dash.
   */
  const format = (
    msat: Msat | null,
    asset: MsatDisplayAsset,
    { full = false, hideable = true, sign }: FormatOptions = {},
  ) => {
    if (isHidden && hideable) return HIDDEN_AMOUNT
    if (msat === null) return UNKNOWN_AMOUNT

    const { amount: units, decimals } = msatDisplayUnits(msat, asset, unit, full)
    const amount = formatUnits(units, decimals)

    const unsigned = (() => {
      if (!asset.isNative || unit === 'btc') {
        return t('{{amount}} {{symbol}}', { amount, symbol: asset.symbol })
      }

      return unit === 'sat' ? t('{{amount}} sats', { amount }) : t('{{amount}} msat', { amount })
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
