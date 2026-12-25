import { useTranslation } from 'react-i18next'

import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'

/** "Account 1 · Liquid Testnet": whose Lightning a page is of, which need not be the account Home shows. */
export function useAccountNetworkLabel({ chain, scope }: ScopedChain) {
  const { t } = useTranslation()
  const { accountGroups } = useWalletSelection()
  const account = accountGroups.find(group => group.id === scope.accountGroupId)

  return account && t('{{name}} · {{network}}', { name: account.name, network: chain.name })
}
