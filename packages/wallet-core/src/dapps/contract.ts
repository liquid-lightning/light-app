import type {
  Caip25CreateSessionParams,
  Caip25ScopedProperties,
  Caip25Scopes,
} from '@repo/wallet-rpc'

import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'

/**
 * The chain-agnostic dApp contract. Chain families plug in through `DappChainFamily`; a transport
 * (WalletConnect, later others) drives `DappAuthorization` and delivers its notices. Nothing here
 * names a chain, a namespace or a transport.
 */

/** Which transport a session belongs to, and the session's id there (the WalletConnect topic). */
export type DappTransportSessionRef = {
  transport: string
  id: string
}

/** How far the transport could vouch that the requester really is `origin`. */
export type DappVerification = 'verified' | 'unverified' | 'mismatch'

/** Who asks: an http(s) origin as the transport established it, and what the dapp says of itself. */
export type DappRequester = {
  origin: string
  verification: DappVerification
  name?: string
  iconUrl?: string
}

/** A method a chain family serves on its chains. Ids are the family's own, unprefixed. */
export type DappMethodDescriptor = {
  id: string
  /** A read the user may allow to run without asking; signing and spending always ask. */
  preApprovable: boolean
  /**
   * Set on a method that asks to use another chain instead of serving a call: `switch` names a
   * chain the wallet knows, `add` proposes a new network.
   */
  chainRequest?: 'add' | 'switch'
}

/** One call on one of the family's chains, after the core authorized it for the session. */
export type DappFamilyCall = {
  chainId: string
  method: string
  params: unknown
  accountGroupIds: readonly AccountGroupId[]
  /** Methods the user allowed to run without asking on this chain. */
  preApproved: ReadonlySet<string>
  requester: DappRequester
}

/** A network a dapp proposed, validated by its family and not stored yet. */
export type PreparedChainAddition = {
  /** The family's add-chain page data; `kind` is family-prefixed (`liquid.addChain`). */
  confirmation: { kind: string; requester: DappRequester }
  /** Stores the network; resolves with its CAIP-2 id and display name. */
  commit: () => Promise<{ chainId: string; name: string }>
}

/** What changed in the wallet, as a session on a chain may need to hear it. */
export type DappWalletChange = 'accounts' | 'chain'

/** A chain family as the dApp core sees it. Several families may share one CAIP-2 namespace. */
export type DappChainFamily = {
  id: string
  /** The CAIP-2 namespaces its chains live in; only a pre-filter, ownership is `resolveChain`. */
  namespaces: readonly string[]
  /** The chain's display name when this family owns the CAIP-2 id (built-in or user-added). */
  resolveChain: (chainId: string) => Promise<{ name: string } | null>
  methods: readonly DappMethodDescriptor[]
  /** The events a session may receive on the family's chains. */
  events: readonly string[]
  /** The dapp-facing CAIP-10 accounts of the granted account groups on one chain. */
  resolveAccounts: (input: {
    chainId: string
    accountGroupIds: readonly AccountGroupId[]
    origin: string
  }) => Promise<string[]>
  /** Serves one call. Never receives a `chainRequest` method. */
  dispatch: (call: DappFamilyCall) => Promise<unknown>
  /** For a `switch` method: the CAIP-2 chain id the dapp asks for. */
  parseSwitchChain?: (method: string, params: unknown) => string
  /** For an `add` method: validates the proposed network for the add page. */
  prepareChainAddition?: (input: {
    method: string
    params: unknown
    requester: DappRequester
  }) => Promise<PreparedChainAddition>
  /**
   * Family events that follow a wallet change on one of its chains (`chainId`), beyond
   * `accountsChanged` / `chainChanged`.
   */
  followUpEvents?: (
    change: DappWalletChange,
    chainId: string,
  ) => readonly { name: string; data?: unknown }[]
}

/** What a session was granted, per chain, in the CAIP-25 shape a transport turns into its own. */
export type DappSessionGrant = {
  sessionScopes: Caip25Scopes
  scopedProperties: Caip25ScopedProperties
  /** When the session ends unless used again (ms since epoch). */
  expiresAt: number
}

/** A connection the user approved; nothing is stored until the transport commits its session id. */
export type PendingDappSession = DappSessionGrant & {
  commit: (sessionId: string) => Promise<void>
}

/** What the core tells a transport about its sessions. */
export type DappSessionNotice =
  | {
      type: 'event'
      session: DappTransportSessionRef
      chainId: string
      name: string
      data: unknown
    }
  /** Accounts, chains or methods changed: the transport re-reads `getSession` and updates the dapp. */
  | { type: 'scopesChanged'; session: DappTransportSessionRef }
  /** The wallet ended the session (disconnect, last account removed, expiry). */
  | { type: 'ended'; session: DappTransportSessionRef }

/** The entry points a dApp transport calls. */
export type DappAuthorization = {
  /** Asks the user to connect; rejects (4001) on refusal, (5100) when no chain is supported. */
  createSession: (input: {
    transport: string
    requester: DappRequester
    params: Caip25CreateSessionParams
  }) => Promise<PendingDappSession>
  /** The live session's current grant, or null when there is none. Rejects (4900) while locked. */
  getSession: (input: { session: DappTransportSessionRef }) => Promise<DappSessionGrant | null>
  /** Serves a call on one chain of the session, chain requests included. */
  invokeMethod: (input: {
    session: DappTransportSessionRef
    requester: DappRequester
    chainId: string
    request: { method: string; params: unknown }
  }) => Promise<unknown>
  /** The dapp ended the session; no `ended` notice follows. */
  revokeSession: (input: { session: DappTransportSessionRef }) => Promise<{ revoked: boolean }>
  /** The transport's live sessions, for reconciling with its own store. Rejects (4900) while locked. */
  listSessions: (input: {
    transport: string
  }) => Promise<{ session: DappTransportSessionRef; expiresAt: number }[]>
  /** Returns an unsubscribe function. */
  subscribe: (listener: (notice: DappSessionNotice) => void) => () => void
}
