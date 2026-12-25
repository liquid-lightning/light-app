import { useTranslation } from 'react-i18next'

import { trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import type { Token } from '@/app-screens/app/screens/Home/tokens'

import { useFormatAmount } from './use-format-amount'

/** A token's total and the unit it reads in, as shown and as read aloud. */
export function useAssetTotal(token: Token) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()

  return {
    total: format(token.total, token),
    // Nothing tells its decimals, and the asset's name already is its ID.
    unit: trustOf(token.lead) === 'unlisted' ? t('raw units') : unitOf(token),
  }
}
