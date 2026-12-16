import { ListGroup } from 'heroui-native'

import { useWalletSelection } from '@/api/modules/wallet'
import { ConnectedDappsList } from '@/common/ConnectedDapps'
import { UiPage } from '@/ui/UiPage'

/** The selected account's connected dapps; each opens its permissions. */
export default function DappsList() {
  const { accountGroup } = useWalletSelection()

  return (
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
  )
}
