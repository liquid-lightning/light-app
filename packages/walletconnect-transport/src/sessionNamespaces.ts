import type { Caip217Scopes, Caip25CreateSessionParams } from '@repo/wallet-rpc'
import type { ProposalTypes, SessionTypes } from '@walletconnect/types'
import { getChainsFromNamespace, parseNamespaceKey } from '@walletconnect/utils'

/**
 * A proposal as CAIP-25 `wallet_createSession` params: required and optional namespaces merged
 * into one set of CAIP-217 scopes keyed by chain id (the 2025-08 revision has no required scopes),
 * and the proposal's session properties as `properties`. A bare namespace key listing no chains
 * names no chain and is dropped.
 */
export function toCreateSessionParams(proposal: ProposalTypes.Struct): Caip25CreateSessionParams {
  const merged = new Map<string, { methods: Set<string>; notifications: Set<string> }>()
  const namespaces = [proposal.requiredNamespaces, proposal.optionalNamespaces]

  for (const [key, namespace] of namespaces.flatMap(entries => Object.entries(entries ?? {}))) {
    for (const chainId of getChainsFromNamespace(key, namespace)) {
      const scope = merged.get(chainId) ?? { methods: new Set(), notifications: new Set() }

      for (const method of namespace.methods) scope.methods.add(method)
      for (const event of namespace.events) scope.notifications.add(event)
      merged.set(chainId, scope)
    }
  }

  const scopes: Caip217Scopes = {}

  for (const [chainId, { methods, notifications }] of merged) {
    scopes[chainId] = { methods: [...methods], notifications: [...notifications] }
  }

  const { sessionProperties } = proposal

  return sessionProperties ? { properties: sessionProperties, scopes } : { scopes }
}

/**
 * The provider's chain-keyed CAIP-217 scopes as WalletConnect session namespaces, one key per
 * CAIP-2 namespace listing its chains, accounts and the union of their methods and events. dApp
 * libraries (Reown AppKit) read accounts only under the namespace key; the provider still
 * enforces methods per chain.
 */
export function toSessionNamespaces(scopes: Caip217Scopes): SessionTypes.Namespaces {
  const merged = new Map<
    string,
    { accounts: Set<string>; chains: string[]; events: Set<string>; methods: Set<string> }
  >()

  for (const [chainId, scope] of Object.entries(scopes)) {
    const key = parseNamespaceKey(chainId)
    const namespace = merged.get(key) ?? {
      accounts: new Set(),
      chains: [],
      events: new Set(),
      methods: new Set(),
    }

    namespace.chains.push(chainId)
    for (const account of scope.accounts ?? []) namespace.accounts.add(account)
    for (const method of scope.methods) namespace.methods.add(method)
    for (const event of scope.notifications) namespace.events.add(event)
    merged.set(key, namespace)
  }

  const namespaces: SessionTypes.Namespaces = {}

  for (const [key, { accounts, chains, events, methods }] of merged) {
    namespaces[key] = {
      accounts: [...accounts],
      chains,
      events: [...events],
      methods: [...methods],
    }
  }

  return namespaces
}
