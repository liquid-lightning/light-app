import type { AccountModelState } from '../model/account-model'
import { isLiveDappSession } from '../model/dapp-session'

export type RemoveExpiredDappSessionsResult = {
  accountModel: AccountModelState
  removed: number
}

export function removeExpiredDappSessions(
  accountModel: AccountModelState,
  now: number,
): RemoveExpiredDappSessionsResult {
  const live = Object.entries(accountModel.dappSessions).filter(([, session]) =>
    isLiveDappSession(session, now),
  )
  const removed = Object.keys(accountModel.dappSessions).length - live.length

  if (removed === 0) return { accountModel, removed }

  return {
    accountModel: { ...accountModel, dappSessions: Object.fromEntries(live), updatedAt: now },
    removed,
  }
}
