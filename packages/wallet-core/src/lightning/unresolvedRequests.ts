import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { LightningScope } from './contract'

/**
 * BOLT12 requests (offers, invoices) per scope whose payment may have gone out, in memory. Such a
 * payment has no hash before the node answers, so only its request string tells a new payment of
 * it from a repeat.
 */
export type UnresolvedRequests = {
  has: (scope: LightningScope, request: string) => boolean
  add: (scope: LightningScope, request: string) => void
  delete: (scope: LightningScope, request: string) => void
  /** The scope's unresolved requests. */
  list: (scope: LightningScope) => string[]
  removeAccount: (accountGroupId: AccountGroupId) => void
}

type Entry = { accountGroupId: AccountGroupId; chainId: string; request: string }

const SEPARATOR = '::'

export function createUnresolvedRequests(): UnresolvedRequests {
  const entries = new Map<string, Entry>()
  const keyOf = (scope: LightningScope, request: string) =>
    [scope.accountGroupId, scope.chainId, request].join(SEPARATOR)

  return {
    has: (scope, request) => entries.has(keyOf(scope, request)),

    add(scope, request) {
      entries.set(keyOf(scope, request), {
        accountGroupId: scope.accountGroupId,
        chainId: scope.chainId,
        request,
      })
    },

    delete(scope, request) {
      entries.delete(keyOf(scope, request))
    },

    list: scope =>
      [...entries.values()]
        .filter(
          entry => entry.accountGroupId === scope.accountGroupId && entry.chainId === scope.chainId,
        )
        .map(entry => entry.request),

    removeAccount(accountGroupId) {
      for (const [key, entry] of [...entries]) {
        if (entry.accountGroupId === accountGroupId) entries.delete(key)
      }
    },
  }
}
