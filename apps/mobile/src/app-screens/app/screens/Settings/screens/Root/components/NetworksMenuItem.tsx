import { Link } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'

/** Opens the networks; says whether Home shows the main ones or the test ones. */
export function NetworksMenuItem() {
  const { t } = useTranslation()
  const { isTest } = useWalletSelection()

  return (
    <Link href='/settings/networks' asChild>
      <UiListGroupValueItem title={t('Networks')} value={isTest ? t('Testnet') : t('Mainnet')} />
    </Link>
  )
}
