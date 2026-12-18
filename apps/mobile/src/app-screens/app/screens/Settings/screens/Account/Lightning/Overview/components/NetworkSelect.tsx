import { router } from 'expo-router'
import { ListGroup } from 'heroui-native'
import { GlobeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { inNetworkOrder } from '@/app-screens/app/hooks/use-lightning-chains'
import { useAccountLightningChain } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningChainGuard'
import UiSelectListItem from '@/ui/UiSelect/list-item'

/**
 * The network the account's Lightning page shows, among every network of the
 * wallet; another one opens the page on it. The global network selection
 * stays as it is.
 */
export function NetworkSelect() {
  const { t } = useTranslation()
  const { chain, scope } = useAccountLightningChain()
  const { chains } = useWalletSelection()

  return (
    <ListGroup>
      <UiSelectListItem
        icon={GlobeIcon}
        title={t('Network')}
        options={inNetworkOrder(chains).map(({ id, name }) => ({ value: id, label: name }))}
        value={chain.id}
        onValueChange={chainId =>
          router.replace({
            pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
            params: { accountGroupId: scope.accountGroupId, chainId },
          })
        }
      />
    </ListGroup>
  )
}
