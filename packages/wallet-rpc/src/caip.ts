/**
 * The CAIP Multichain API as of the CAIP-25 revision of 2025-08: wallet_createSession (CAIP-25),
 * wallet_invokeMethod (CAIP-27), wallet_getSession (CAIP-312), wallet_revokeSession (CAIP-285),
 * wallet_sessionChanged (CAIP-311) and wallet_notify (CAIP-319), with CAIP-217 scope objects and
 * CAIP-171 session identifiers.
 */

/**
 * CAIP-2: `chain_id: namespace + ":" + reference`, with `namespace: [-a-z0-9]{3,8}` and
 * `reference: [-_a-zA-Z0-9]{1,32}`.
 */
const CAIP2_NAMESPACE = '[-a-z0-9]{3,8}'
const CAIP2_REFERENCE = '[-_a-zA-Z0-9]{1,32}'

/** CAIP-10: `account_id: chain_id + ":" + account_address`, `account_address: [-.%a-zA-Z0-9]{1,128}`. */
const CAIP10_ACCOUNT_ADDRESS = '[-.%a-zA-Z0-9]{1,128}'

const CAIP2_CHAIN_ID_PATTERN = new RegExp(
  `^(?<namespace>${CAIP2_NAMESPACE}):(?<reference>${CAIP2_REFERENCE})$`,
  'u',
)
const CAIP10_ACCOUNT_ID_PATTERN = new RegExp(
  `^(?<namespace>${CAIP2_NAMESPACE}):(?<reference>${CAIP2_REFERENCE}):(?<address>${CAIP10_ACCOUNT_ADDRESS})$`,
  'u',
)

export type Caip2ChainId = { chainId: string; namespace: string; reference: string }

export type Caip10AccountId = Caip2ChainId & { accountId: string; address: string }

/** The parts of a CAIP-2 chain id; null when `value` is not one. */
export function parseCaip2ChainId(value: string): Caip2ChainId | null {
  const groups = CAIP2_CHAIN_ID_PATTERN.exec(value)?.groups

  if (!groups?.namespace || !groups.reference) return null

  return { chainId: value, namespace: groups.namespace, reference: groups.reference }
}

/** The parts of a CAIP-10 account id; null when `value` is not one. */
export function parseCaip10AccountId(value: string): Caip10AccountId | null {
  const groups = CAIP10_ACCOUNT_ID_PATTERN.exec(value)?.groups

  if (!groups?.namespace || !groups.reference || !groups.address) return null

  return {
    accountId: value,
    address: groups.address,
    chainId: `${groups.namespace}:${groups.reference}`,
    namespace: groups.namespace,
    reference: groups.reference,
  }
}

/** The CAIP-10 account id of `address` on the CAIP-2 chain `chainId`. */
export function toCaip10AccountId(chainId: string, address: string): string {
  return `${chainId}:${address}`
}

export const CAIP_METHODS = {
  createSession: 'wallet_createSession',
  getSession: 'wallet_getSession',
  invokeMethod: 'wallet_invokeMethod',
  revokeSession: 'wallet_revokeSession',
} as const

export const CAIP_NOTIFICATIONS = {
  notify: 'wallet_notify',
  sessionChanged: 'wallet_sessionChanged',
} as const

/**
 * CAIP-217 scope object, keyed by a CAIP-2 chain id (or a namespace with `references`). CAIP-25
 * (2025-08) accepts only chain-keyed scope objects ("Removed Namespace-scoped `scopeObjects`"),
 * so a CAIP-25 session's scopes never carry `references`.
 */
export type Caip217ScopeObject = {
  references?: string[]
  accounts?: string[]
  methods: string[]
  notifications: string[]
  capabilities?: Record<string, unknown>
}

export type Caip217Scopes = Record<string, Caip217ScopeObject>

/** CAIP-171: unique, closeable, at least 96 bits of entropy. */
export type Caip171SessionId = string

export type Caip25CreateSessionParams = {
  sessionId?: Caip171SessionId
  scopes: Caip217Scopes
  properties?: Record<string, unknown>
}

export type Caip25CreateSessionResult = {
  sessionId: Caip171SessionId
  scopes: Caip217Scopes
  properties?: Record<string, unknown>
}

export type Caip27InvokeMethodParams = {
  sessionId?: Caip171SessionId
  chainId: string
  request: { method: string; params: unknown }
  capabilities?: Record<string, unknown>
}

/** Method errors travel inside the envelope; session and connection errors replace it. */
export type Caip27InvokeMethodResult = { sessionId?: Caip171SessionId; chainId: string } & (
  | { result: { method: string; result: unknown } }
  | { error: { code: number; message: string; data?: unknown } }
)

export type Caip312GetSessionParams = { sessionId?: Caip171SessionId }

export type Caip312GetSessionResult = { sessionScopes: Caip217Scopes }

export type Caip285RevokeSessionParams = { sessionId?: Caip171SessionId }

export type Caip285RevokeSessionResult = true

/** CAIP-311; empty `sessionScopes` is the wallet revoking the session (CAIP-316). */
export type Caip311SessionChangedParams = {
  sessionId?: Caip171SessionId
  sessionScopes: Caip217Scopes
}

export type Caip319NotifyParams = {
  sessionId?: Caip171SessionId
  scope: string
  notification: { method: string; params: unknown }
}
