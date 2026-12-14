import type { DappTransportSessionRef } from '../../../dapps/contract'
import type { AccountModelState } from '../model/account-model'
import type { DappSessionRecord } from '../model/dapp-session'

/** The stored session of a transport session, expired or not. */
export function findDappSession(
  accountModel: AccountModelState,
  ref: DappTransportSessionRef,
): DappSessionRecord | null {
  return (
    Object.values(accountModel.dappSessions).find(
      session => session.transport === ref.transport && session.transportSessionId === ref.id,
    ) ?? null
  )
}
