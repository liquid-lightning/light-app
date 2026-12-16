import { useQueries } from '@tanstack/react-query'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'
import { UNKNOWN_AMOUNT } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import type { TranslationKey } from '@/core/localization/resources'
import {
  type LightningDisplayUnit,
  lightningDisplayUnitStore,
} from '@/store/modules/lightning-display-unit'
import UiSelectListItem from '@/ui/UiSelect/list-item'

// Source keys, translated at render: module scope would freeze the first locale.
// light-app's labels (`SettingsTab.kt:65-87`); whole coins read as the native assets' symbols.
const UNIT_LABELS = {
  sat: 'sat',
  msat: 'msat',
} as const satisfies Record<Exclude<LightningDisplayUnit, 'btc'>, TranslationKey>

const UNITS: readonly LightningDisplayUnit[] = ['sat', 'msat', 'btc']

type Props = {
  /** The networks the selected account has Lightning on; at least one. */
  scopedChains: ScopedChain[]
}

/**
 * light-app's display unit for Lightning amounts. Whole coins are named by the
 * native asset of each network with Lightning.
 */
export function LightningDisplayUnitMenuItem({ scopedChains }: Props) {
  const { t } = useTranslation()
  const portfolios = useQueries({
    queries: scopedChains.map(scopedChain => walletQueries.portfolio(scopedChain.scope)),
  })
  const unit = lightningDisplayUnitStore.useStore(state => state.unit)
  const setUnit = lightningDisplayUnitStore.useStore(state => state.setUnit)

  // Known once a network's first sync produced data.
  const coinSymbols = new Set(
    portfolios.flatMap(portfolio => {
      const symbol = portfolio.data?.data?.assets.find(asset => asset.isNative)?.symbol

      return symbol === undefined ? [] : [symbol]
    }),
  )
  const coinLabel = [...coinSymbols].join(' / ') || UNKNOWN_AMOUNT

  return (
    <UiSelectListItem
      icon={ZapIcon}
      title={t('Display unit')}
      options={UNITS.map(value => ({
        value,
        label: value === 'btc' ? coinLabel : t(UNIT_LABELS[value]),
      }))}
      value={unit}
      onValueChange={setUnit}
    />
  )
}
