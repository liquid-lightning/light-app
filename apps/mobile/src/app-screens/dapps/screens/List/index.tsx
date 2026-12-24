import { router } from 'expo-router'
import { ListGroup } from 'heroui-native'
import { XIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { ConnectedDappsList } from '@/common/ConnectedDapps'
import { UiPage } from '@/ui/UiPage'
import { UiStackHeaderButton } from '@/ui/UiStackHeaderButton'

/** The selected account's connected dapps; each opens its permissions. */
export default function DappsList() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()

  return (
    <>
      <UiStackHeaderButton
        sfSymbol='xmark'
        icon={XIcon}
        label={t('Close')}
        onPress={() => router.back()}
      />
      <ConnectedDappsList
        accountGroupId={accountGroup.id}
        dappHref={sessionId => ({ pathname: '/dapps/[sessionId]', params: { sessionId } })}
        renderState={state => <UiPage isCentered>{state}</UiPage>}
        renderRows={rows => (
          <UiPage>
            <ListGroup>{rows}</ListGroup>
          </UiPage>
        )}
      />
    </>
  )
}
