import type { AccountModelState } from '../model/account-model'
import type { DappSessionChainScope } from '../model/dapp-session'
import type { ChainId, DappSessionId } from '../model/identifiers'

export type AddDappSessionChainInput = {
  accountModel: AccountModelState
  chainId: ChainId
  scope: DappSessionChainScope
  sessionId: DappSessionId
  updatedAt: number
}

export type AddDappSessionChainResult = {
  accountModel: AccountModelState
  added: boolean
}

/** Adds a chain to a stored session; a chain it already has keeps its scope. */
export function addDappSessionChain(input: AddDappSessionChainInput): AddDappSessionChainResult {
  const session = input.accountModel.dappSessions[input.sessionId]

  if (!session || session.scopes[input.chainId]) {
    return { accountModel: input.accountModel, added: false }
  }

  const updatedAt = input.updatedAt

  return {
    accountModel: {
      ...input.accountModel,
      dappSessions: {
        ...input.accountModel.dappSessions,
        [session.id]: {
          ...session,
          scopes: { ...session.scopes, [input.chainId]: input.scope },
          updatedAt,
        },
      },
      updatedAt,
    },
    added: true,
  }
}
