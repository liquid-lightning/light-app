import { useLocalSearchParams } from 'expo-router'

import { ConnectedDappDetails } from '@/common/ConnectedDapps'

/** One connected dapp of the account in Settings. */
export default function ConnectedDappItem() {
  const { accountGroupId, sessionId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/connected-dapps/[sessionId]'>()

  return (
    <ConnectedDappDetails
      accountGroupId={accountGroupId}
      sessionId={sessionId}
      listHref={{
        pathname: '/settings/account/[accountGroupId]/connected-dapps',
        params: { accountGroupId },
      }}
    />
  )
}
