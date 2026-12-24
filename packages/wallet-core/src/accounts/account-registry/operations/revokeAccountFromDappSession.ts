import type { AccountModelState } from '../model/account-model'
import { withDappSessionAccounts } from '../model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../model/identifiers'

export type RevokeAccountFromDappSessionInput = {
  accountGroupId: AccountGroupId
  accountModel: AccountModelState
  sessionId: DappSessionId
  updatedAt: number
}

export type RevokeAccountFromDappSessionResult = {
  accountModel: AccountModelState
  revoked: boolean
  sessionRemoved: boolean
}

export function revokeAccountFromDappSession(
  input: RevokeAccountFromDappSessionInput,
): RevokeAccountFromDappSessionResult {
  const session = input.accountModel.dappSessions[input.sessionId]

  if (!session || !session.accountGroupIds.includes(input.accountGroupId)) {
    return { accountModel: input.accountModel, revoked: false, sessionRemoved: false }
  }

  const updatedAt = input.updatedAt
  const remaining = session.accountGroupIds.filter(id => id !== input.accountGroupId)
  const dappSessions = { ...input.accountModel.dappSessions }

  if (remaining.length === 0) {
    delete dappSessions[input.sessionId]

    return {
      accountModel: { ...input.accountModel, dappSessions, updatedAt },
      revoked: true,
      sessionRemoved: true,
    }
  }

  dappSessions[input.sessionId] = {
    ...withDappSessionAccounts(session, remaining, session.defaultAccountGroupId),
    updatedAt,
  }

  return {
    accountModel: { ...input.accountModel, dappSessions, updatedAt },
    revoked: true,
    sessionRemoved: false,
  }
}
