import type { AccountModelState } from '../model/account-model'
import { type DappSessionRecord, withDappSessionAccounts } from '../model/dapp-session'
import type { DappSessionId } from '../model/identifiers'

export type UpdateDappSessionInput = {
  accountModel: AccountModelState
  session: Pick<DappSessionRecord, 'accountGroupIds' | 'expiresAt' | 'scopes'>
  sessionId: DappSessionId
  updatedAt: number
}

/** Replaces a stored session's accounts and scopes, as a CAIP-25 update with its `sessionId` asks. */
export function updateDappSession(input: UpdateDappSessionInput): AccountModelState {
  const session = input.accountModel.dappSessions[input.sessionId]

  if (!session) return input.accountModel

  return {
    ...input.accountModel,
    dappSessions: {
      ...input.accountModel.dappSessions,
      [session.id]: {
        ...withDappSessionAccounts(
          session,
          input.session.accountGroupIds,
          session.defaultAccountGroupId,
        ),
        expiresAt: input.session.expiresAt,
        scopes: input.session.scopes,
        updatedAt: input.updatedAt,
      },
    },
    updatedAt: input.updatedAt,
  }
}
