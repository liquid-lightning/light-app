import { type AccountModelIdCrypto, createDappSessionId } from '../ids/createAccountModelId'
import type { AccountModelState } from '../model/account-model'
import type { DappSessionRecord } from '../model/dapp-session'

export type GrantDappSessionInput = {
  accountModel: AccountModelState
  createdAt: number
  crypto: AccountModelIdCrypto
  session: Omit<DappSessionRecord, 'createdAt' | 'id' | 'updatedAt'>
}

export type GrantDappSessionResult = {
  accountModel: AccountModelState
  dappSession: DappSessionRecord
}

export function grantDappSession(input: GrantDappSessionInput): GrantDappSessionResult {
  const now = input.createdAt
  const dappSession: DappSessionRecord = {
    ...input.session,
    accountGroupIds: [...new Set(input.session.accountGroupIds)],
    createdAt: now,
    id: createDappSessionId(input.crypto),
    updatedAt: now,
  }

  return {
    accountModel: {
      ...input.accountModel,
      dappSessions: {
        ...input.accountModel.dappSessions,
        [dappSession.id]: dappSession,
      },
      updatedAt: now,
    },
    dappSession,
  }
}
