import {
  type Caip25CreateSessionParams,
  type Caip25ScopedProperties,
  type Caip25ScopeObject,
  type Caip25Scopes,
  JETTY_METHOD_POLICY_PROPERTY,
} from '@repo/wallet-rpc'

import type { DappSessionChainScope } from '../accounts/account-registry/model/dapp-session'

export function mergeRequestedScopes(params: Caip25CreateSessionParams): Caip25Scopes {
  const merged: Caip25Scopes = {}

  for (const source of [params.requiredScopes, params.optionalScopes]) {
    for (const [scopeString, scope] of Object.entries(source ?? {})) {
      const existing = merged[scopeString]

      merged[scopeString] = existing
        ? {
            accounts: dedupe([...(existing.accounts ?? []), ...(scope.accounts ?? [])]),
            methods: dedupe([...existing.methods, ...scope.methods]),
            notifications: dedupe([...existing.notifications, ...scope.notifications]),
            references: dedupe([...(existing.references ?? []), ...(scope.references ?? [])]),
          }
        : normalizeScopeObject(scope)
    }
  }

  return merged
}

export function toCaip25Scopes(
  scopes: Record<string, DappSessionChainScope>,
  accountsByChain: Record<string, string[]> = {},
): Caip25Scopes {
  return Object.fromEntries(
    Object.entries(scopes).map(([chainId, scope]) => [
      chainId,
      {
        accounts: accountsByChain[chainId] ?? [],
        methods: Object.keys(scope.methods).sort(),
        notifications: [...scope.events],
      },
    ]),
  )
}

/** Per chain, which granted methods run without asking (`true`) and which ask (`false`). */
export function toCaip25ScopedProperties(
  scopes: Record<string, DappSessionChainScope>,
): Caip25ScopedProperties {
  return Object.fromEntries(
    Object.entries(scopes).map(([chainId, scope]) => [
      chainId,
      { [JETTY_METHOD_POLICY_PROPERTY]: { ...scope.methods } },
    ]),
  )
}

function normalizeScopeObject(scope: Caip25ScopeObject): Caip25ScopeObject {
  return {
    accounts: dedupe(scope.accounts ?? []),
    methods: dedupe(scope.methods),
    notifications: dedupe(scope.notifications),
    references: dedupe(scope.references ?? []),
  }
}

function dedupe<T>(values: T[]): T[] {
  return [...new Set(values)]
}
