import type {
  CAIP_METHODS,
  CAIP_NOTIFICATIONS,
  Caip25CreateSessionParams,
  Caip25CreateSessionResult,
  Caip27InvokeMethodParams,
  Caip27InvokeMethodResult,
  Caip285RevokeSessionParams,
  Caip285RevokeSessionResult,
  Caip311SessionChangedParams,
  Caip312GetSessionParams,
  Caip312GetSessionResult,
  Caip319NotifyParams,
} from '@repo/wallet-rpc'

/**
 * The wallet's dapp side is the CAIP Multichain API: a transport turns its own protocol into
 * these requests and these notifications back into its own protocol.
 */

/**
 * Who asks, as the transport knows it: what the dapp declares about itself (WalletConnect peer
 * metadata) and what could be verified (WalletConnect Verify API). Same shapes, so a transport
 * passes them through unchanged.
 */
export type DappRequester = {
  metadata: { name: string; description?: string; url: string; icons: string[] }
  verified: { origin: string; validation: 'VALID' | 'INVALID' | 'UNKNOWN'; isScam?: boolean }
}

export type DappRequestContext = {
  /**
   * Required by `wallet_createSession`, whose session keeps it; other methods use the requester
   * stored on their session.
   */
  requester?: DappRequester
  /** Aborted when the dapp stops waiting (the transport's request or proposal expired). */
  signal?: AbortSignal
}

export type DappRequest =
  | { method: typeof CAIP_METHODS.createSession; params: Caip25CreateSessionParams }
  | { method: typeof CAIP_METHODS.invokeMethod; params: Caip27InvokeMethodParams }
  | { method: typeof CAIP_METHODS.getSession; params: Caip312GetSessionParams }
  | { method: typeof CAIP_METHODS.revokeSession; params: Caip285RevokeSessionParams }

export type DappRequestResult<TRequest extends DappRequest> = {
  [CAIP_METHODS.createSession]: Caip25CreateSessionResult
  [CAIP_METHODS.invokeMethod]: Caip27InvokeMethodResult
  [CAIP_METHODS.getSession]: Caip312GetSessionResult
  [CAIP_METHODS.revokeSession]: Caip285RevokeSessionResult
}[TRequest['method']]

export type DappNotification =
  | { method: typeof CAIP_NOTIFICATIONS.notify; params: Caip319NotifyParams }
  | { method: typeof CAIP_NOTIFICATIONS.sessionChanged; params: Caip311SessionChangedParams }

/** The wallet as a CAIP Multichain API provider. */
export type DappProvider = {
  /** Resolves with the method's result or rejects with an error carrying a JSON-RPC `code`. */
  request: <TRequest extends DappRequest>(
    request: TRequest,
    context?: DappRequestContext,
  ) => Promise<DappRequestResult<TRequest>>
  /** CAIP-311 / CAIP-319 notifications to the dapps. Returns an unsubscribe function. */
  subscribe: (listener: (notification: DappNotification) => void) => () => void
  /**
   * The live sessions and when each ends, for a transport to reconcile its own store; no CAIP
   * method lists sessions. Rejects while locked.
   */
  listSessions: () => Promise<{ sessionId: string; expiresAt: number }[]>
}
