import type { IWalletKit } from '@reown/walletkit'
import {
  DAPP_AUTHORIZATION_ERROR_CODES,
  DappAuthorizationError,
  WALLET_RPC_ERROR_CODES,
  WalletRpcError,
} from '@repo/wallet-core'
import { getSdkError } from '@walletconnect/utils'

export type JsonRpcResponse = Parameters<IWalletKit['respondSessionRequest']>[0]['response']
export type SdkReason = Parameters<IWalletKit['rejectSession']>[0]['reason']

/** The core's errors carry a dApp-facing JSON-RPC code, message and data. */
export function isJsonRpcError(error: unknown): error is DappAuthorizationError | WalletRpcError {
  return error instanceof DappAuthorizationError || error instanceof WalletRpcError
}

export function resultResponse(id: number, result: unknown): JsonRpcResponse {
  // JSON-RPC needs a `result` member; a method resolving with nothing answers `null`.
  return { id, jsonrpc: '2.0', result: result === undefined ? null : result }
}

/**
 * The core's JSON-RPC error unchanged; any other failure becomes a generic internal error so its
 * details never reach the dApp (the caller logs the original).
 */
export function errorResponse(id: number, error: unknown): JsonRpcResponse {
  if (!isJsonRpcError(error)) {
    return {
      error: { code: WALLET_RPC_ERROR_CODES.INTERNAL_ERROR, message: 'Internal error' },
      id,
      jsonrpc: '2.0',
    }
  }

  return {
    error: {
      code: error.code,
      message: error.message,
      // The SDK types `data` as a string but serializes any JSON value; the core sends objects.
      ...(error.data === undefined ? {} : { data: error.data as string }),
    },
    id,
    jsonrpc: '2.0',
  }
}

/** A request from a site the Verify API flagged as malicious, refused without asking. */
export function flaggedRequestResponse(id: number): JsonRpcResponse {
  return {
    error: {
      code: DAPP_AUTHORIZATION_ERROR_CODES.UNAUTHORIZED,
      message: 'This site is flagged as malicious.',
    },
    id,
    jsonrpc: '2.0',
  }
}

export const FLAGGED_PROPOSAL_REASON: SdkReason = getSdkError(
  'USER_REJECTED',
  'This site is flagged as malicious.',
)

/** The dApp requires chains or methods the wallet cannot grant. */
export const UNSUPPORTED_CHAINS_REASON: SdkReason = getSdkError('UNSUPPORTED_CHAINS')

/**
 * Why a proposal is refused, from the core's `createSession` rejection:
 * - 5100 (no requested chain is supported, or a required one or its methods are not) →
 *   `UNSUPPORTED_CHAINS`;
 * - 4001 (the user refused), 4900 (the wallet stayed locked), -32602 (an origin or proposal the
 *   core cannot accept) and any other failure → `USER_REJECTED`: the wallet declines, and the dApp
 *   learns nothing more specific than a refusal.
 */
export function proposalRejectionReason(error: unknown): SdkReason {
  return error instanceof DappAuthorizationError &&
    error.code === DAPP_AUTHORIZATION_ERROR_CODES.UNSUPPORTED_SCOPES
    ? UNSUPPORTED_CHAINS_REASON
    : getSdkError('USER_REJECTED')
}

/** The wallet approved, but the session could not be stored or set up. */
export const SETTLEMENT_FAILED_REASON: SdkReason = getSdkError('SESSION_SETTLEMENT_FAILED')

/** The wallet ended the session. */
export const USER_DISCONNECTED_REASON: SdkReason = getSdkError('USER_DISCONNECTED')
