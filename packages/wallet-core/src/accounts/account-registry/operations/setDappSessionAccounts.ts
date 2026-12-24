import type { AccountModelState } from '../model/account-model'
import { withDappSessionAccounts } from '../model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../model/identifiers'

export type SetDappSessionAccountsInput = {
  accountGroupIds: readonly AccountGroupId[]
  accountModel: AccountModelState
  /** Becomes the session's default account; left out, the session keeps the one it has. */
  defaultAccountGroupId?: AccountGroupId
  sessionId: DappSessionId
  updatedAt: number
}

/** Replaces the accounts a session holds, and names the one its requests run on by default. */
export function setDappSessionAccounts(input: SetDappSessionAccountsInput): AccountModelState {
  const session = input.accountModel.dappSessions[input.sessionId]

  if (!session) return input.accountModel

  return {
    ...input.accountModel,
    dappSessions: {
      ...input.accountModel.dappSessions,
      [session.id]: {
        ...withDappSessionAccounts(
          session,
          input.accountGroupIds,
          input.defaultAccountGroupId ?? session.defaultAccountGroupId,
        ),
        updatedAt: input.updatedAt,
      },
    },
    updatedAt: input.updatedAt,
  }
}
