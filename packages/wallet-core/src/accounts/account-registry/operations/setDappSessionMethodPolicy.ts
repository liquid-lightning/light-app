import type { AccountModelState } from '../model/account-model'
import type { DappSessionChainScope } from '../model/dapp-session'
import type { DappSessionId } from '../model/identifiers'

export type SetDappSessionMethodPolicyInput = {
  accountModel: AccountModelState
  /** Per chain of the session: the granted methods that run without asking; the rest ask. */
  preApproved: Record<string, readonly string[]>
  sessionId: DappSessionId
  updatedAt: number
}

export type SetDappSessionMethodPolicyResult = {
  accountModel: AccountModelState
  updated: boolean
}

/** Chains left out of `preApproved` keep their policy. */
export function setDappSessionMethodPolicy(
  input: SetDappSessionMethodPolicyInput,
): SetDappSessionMethodPolicyResult {
  const session = input.accountModel.dappSessions[input.sessionId]

  if (!session) {
    return { accountModel: input.accountModel, updated: false }
  }

  const scopes: Record<string, DappSessionChainScope> = { ...session.scopes }
  let updated = false

  for (const [chainId, preApproved] of Object.entries(input.preApproved)) {
    const scope = scopes[chainId]

    if (!scope) continue

    const methods = Object.fromEntries(
      Object.keys(scope.methods).map(method => [method, preApproved.includes(method)]),
    )

    if (Object.entries(methods).some(([method, silent]) => scope.methods[method] !== silent)) {
      scopes[chainId] = { ...scope, methods }
      updated = true
    }
  }

  if (!updated) return { accountModel: input.accountModel, updated: false }

  const updatedAt = input.updatedAt
  const dappSessions = {
    ...input.accountModel.dappSessions,
    [input.sessionId]: { ...session, scopes, updatedAt },
  }

  return {
    accountModel: { ...input.accountModel, dappSessions, updatedAt },
    updated: true,
  }
}
