import { ListGroup } from 'heroui-native'
import { ScrollView, View } from 'react-native'

import { useWalletSelection } from '@/api/modules/wallet'
import { ConnectedDappsList } from '@/common/ConnectedDapps'
import { useAppPaddings } from '@/theme/utils'

/** The selected account's connected dapps; each opens its permissions. */
export default function DappsList() {
  const appPaddings = useAppPaddings()
  const { accountGroup } = useWalletSelection()

  return (
    <ConnectedDappsList
      accountGroupId={accountGroup.id}
      dappHref={sessionId => ({ pathname: '/dapps/[sessionId]', params: { sessionId } })}
      renderState={state => (
        <View
          className='bg-background flex-1 items-center justify-center'
          style={{ paddingHorizontal: appPaddings.left }}
        >
          {state}
        </View>
      )}
      renderRows={rows => (
        <ScrollView
          className='bg-background flex-1'
          contentInsetAdjustmentBehavior='automatic'
          contentContainerClassName='py-4'
          contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
        >
          <ListGroup>{rows}</ListGroup>
        </ScrollView>
      )}
    />
  )
}
