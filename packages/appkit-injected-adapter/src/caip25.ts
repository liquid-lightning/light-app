/**
 * The session envelope an injected extension speaks on the page (the Jetty extension's revision of
 * CAIP-25 / CAIP-27): `optionalScopes` in, `sessionScopes` and `scopedProperties` out, plus the
 * extension's `wallet_addChain` and `wallet_switchChain`. A WalletConnect wallet never sees it.
 */

export const CAIP25_METHODS = {
  addChain: 'wallet_addChain',
  createSession: 'wallet_createSession',
  getSession: 'wallet_getSession',
  invokeMethod: 'wallet_invokeMethod',
  revokeSession: 'wallet_revokeSession',
  switchChain: 'wallet_switchChain',
} as const

export type Caip25ScopeObject = {
  accounts?: string[]
  methods: string[]
  notifications: string[]
  references?: string[]
}

export type Caip25Scopes = Record<string, Caip25ScopeObject>

/** Per scope, the extension's own properties, e.g. its method policy. */
export type Caip25ScopedProperties = Record<string, Record<string, unknown>>

export type Caip25CreateSessionResult = {
  scopedProperties?: Caip25ScopedProperties
  sessionProperties?: Record<string, unknown>
  sessionScopes: Caip25Scopes
}

export type Caip25GetSessionResult = {
  scopedProperties?: Caip25ScopedProperties
  sessionScopes: Caip25Scopes
}
