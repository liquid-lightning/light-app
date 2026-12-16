import type { AccountModelState } from '../model/account-model'
import type { DappSessionId } from '../model/identifiers'

export type ExtendDappSessionInput = {
  accountModel: AccountModelState
  expiresAt: number
  sessionId: DappSessionId
  updatedAt: number
}

/** Moves a stored session's end to `expiresAt`. */
export function extendDappSession(input: ExtendDappSessionInput): AccountModelState {
  const session = input.accountModel.dappSessions[input.sessionId]

  if (!session) return input.accountModel

  return {
    ...input.accountModel,
    dappSessions: {
      ...input.accountModel.dappSessions,
      [session.id]: { ...session, expiresAt: input.expiresAt, updatedAt: input.updatedAt },
    },
    updatedAt: input.updatedAt,
  }
}
