import { useLocalSearchParams } from 'expo-router'

import { useWalletSelection } from '@/api/modules/wallet'
import { ConnectedDappDetails } from '@/common/ConnectedDapps'

/** One of the selected account's dapps: the same page Settings opens for it. */
export default function DappsItem() {
  const { sessionId } = useLocalSearchParams<'/dapps/[sessionId]'>()
  const { accountGroup } = useWalletSelection()

  return (
    <ConnectedDappDetails
      accountGroupId={accountGroup.id}
      sessionId={sessionId}
      listHref='/dapps'
    />
  )
}
