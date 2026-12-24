import type { Holding } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { trustOf } from '@/app-screens/app/screens/Home/asset-trust'

import { useFormatAmount } from './use-format-amount'

/** An asset's total and the unit it reads in, as shown and as read aloud. */
export function useAssetTotal(holding: Holding) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()

  return {
    total: format(holding.total, holding),
    // Nothing tells its decimals, and the asset's name already is its ID.
    unit: trustOf(holding) === 'unlisted' ? t('raw units') : unitOf(holding),
  }
}
