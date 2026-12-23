import { useQuery } from '@tanstack/react-query'
import { CoinsIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { type DisplayUnit, displayUnitStore } from '@/store/modules/display-unit'
import UiSelectListItem from '@/ui/UiSelect/list-item'

const UNITS: readonly DisplayUnit[] = ['coin', 'sat']

/**
 * The unit native coins read in everywhere: whole coins, named by the selected networks' native
 * assets ("L-BTC / BTC") once the holdings are read, or sats.
 */
export function DisplayUnitMenuItem() {
  const { t } = useTranslation()
  const selection = useWalletSelection()
  const holdings = useQuery(walletQueries.holdings(selection))
  const unit = displayUnitStore.useStore(state => state.unit)
  const setUnit = displayUnitStore.useStore(state => state.setUnit)

  const coinSymbols = new Set(
    (holdings.data?.assets ?? []).flatMap(holding => (holding.isNative ? [holding.symbol] : [])),
  )
  const coinLabel = [...coinSymbols].join(' / ') || t('Whole coins')

  return (
    <UiSelectListItem
      icon={CoinsIcon}
      title={t('Display unit')}
      options={UNITS.map(value => ({ value, label: value === 'coin' ? coinLabel : t('sats') }))}
      value={unit}
      onValueChange={setUnit}
    />
  )
}
