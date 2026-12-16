import type { AccountGroupId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'

/** The dapps connected to one account, from every account's sessions. */
export function useConnectedDapps(accountGroupId: AccountGroupId) {
  const dappSessions = useQuery(walletQueries.dappSessions())
  const dapps = dappSessions.data?.filter(dapp => dapp.accountGroupIds.includes(accountGroupId))

  return { dappSessions, dapps }
}

/** How many dapps are connected to the account; 0 until they load. */
export function useConnectedDappCount(accountGroupId: AccountGroupId) {
  return useConnectedDapps(accountGroupId).dapps?.length ?? 0
}
