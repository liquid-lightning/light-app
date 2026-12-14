import type { Caip25CreateSessionParams, Caip25Scopes } from '@repo/wallet-rpc'
import type { ProposalTypes, SessionTypes } from '@walletconnect/types'

/**
 * A proposal's required and optional namespaces as CAIP-25 required and optional scopes keyed by
 * chain id (a 2.26 dApp folds required into optional; older ones may still require chains). A
 * namespace is either an inline key (the key is the chain id, `chains` absent) or a bare key
 * listing its `chains`. A bare key without chains stays a bare scope naming no chain, which the
 * core refuses when it is required.
 */
export function toCreateSessionParams(proposal: ProposalTypes.Struct): Caip25CreateSessionParams {
  return {
    optionalScopes: toScopes(proposal.optionalNamespaces),
    requiredScopes: toScopes(proposal.requiredNamespaces),
  }
}

function toScopes(namespaces: ProposalTypes.RequiredNamespaces | undefined): Caip25Scopes {
  const merged = new Map<string, { methods: Set<string>; notifications: Set<string> }>()

  for (const [key, namespace] of Object.entries(namespaces ?? {})) {
    for (const scopeString of namespace.chains ?? [key]) {
      const scope = merged.get(scopeString) ?? { methods: new Set(), notifications: new Set() }

      for (const method of namespace.methods) scope.methods.add(method)
      for (const event of namespace.events) scope.notifications.add(event)
      merged.set(scopeString, scope)
    }
  }

  const scopes: Caip25Scopes = {}

  for (const [scopeString, scope] of merged) {
    scopes[scopeString] = { methods: [...scope.methods], notifications: [...scope.notifications] }
  }

  return scopes
}

/**
 * Granted CAIP-25 scopes as WalletConnect session namespaces, one inline key per chain so the SDK
 * enforces methods and events per chain.
 */
export function toSessionNamespaces(sessionScopes: Caip25Scopes): SessionTypes.Namespaces {
  const namespaces: SessionTypes.Namespaces = {}

  for (const [chainId, scope] of Object.entries(sessionScopes)) {
    namespaces[chainId] = {
      accounts: scope.accounts ?? [],
      chains: [chainId],
      events: scope.notifications,
      methods: scope.methods,
    }
  }

  return namespaces
}
