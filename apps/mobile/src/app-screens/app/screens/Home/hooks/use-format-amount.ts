import { formatUnits } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { useFormatUnits } from '@/common/use-format-units'
import { displayUnitStore } from '@/store/modules/display-unit'
import { HIDDEN_AMOUNT, hiddenAmountsStore } from '@/store/modules/hidden-amounts'

type Options = {
  /**
   * A whole this amount is a part of, in the same base units: the amount reads with at least
   * as many decimals as the whole does ("0.0040" beside "0.0165"), so the parts line up.
   */
  minimumFractionOf?: string
}

/** What reading a balance needs to know of its asset. */
type AmountAsset = { decimals: number; isNative: boolean; symbol: string }

/** How many decimals an amount shows in whole units, trailing zeros dropped. */
const fractionDigitsOf = (amount: string, decimals: number) =>
  formatUnits(amount, decimals).split('.')[1]?.length ?? 0

/**
 * Balances in the display unit the user picked: a native coin in whole coins or sats (its base
 * units), an issued asset in its whole units. `format` masks them while amounts are hidden;
 * `unitOf` names the unit they read in.
 */
export function useFormatAmount() {
  const { t } = useTranslation()
  const unit = displayUnitStore.useStore(state => state.unit)
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const formatLocalized = useFormatUnits()

  const inSats = (asset: Pick<AmountAsset, 'isNative'>) => asset.isNative && unit === 'sat'

  const format = (
    amount: string,
    asset: Pick<AmountAsset, 'decimals' | 'isNative'>,
    { minimumFractionOf }: Options = {},
  ) => {
    if (isHidden) return HIDDEN_AMOUNT

    const decimals = inSats(asset) ? 0 : asset.decimals
    const formatted = formatLocalized(amount, decimals)
    if (minimumFractionOf === undefined) return formatted

    const missing =
      fractionDigitsOf(minimumFractionOf, decimals) - fractionDigitsOf(amount, decimals)
    if (missing <= 0) return formatted

    // The localized separator is the one character between the digits a formatted amount ends
    // in; a whole number has none yet.
    const hasFraction = fractionDigitsOf(amount, decimals) > 0
    const separator = formatLocalized('1', 1).replace(/\d/gu, '')

    return `${formatted}${hasFraction ? '' : separator}${'0'.repeat(missing)}`
  }

  const unitOf = (asset: Pick<AmountAsset, 'isNative' | 'symbol'>) =>
    inSats(asset) ? t('sats') : asset.symbol

  return { format, unitOf }
}
