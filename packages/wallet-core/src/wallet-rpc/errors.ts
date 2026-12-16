import { isRecord } from '../shared/guards'

/**
 * The one table of codes the wallet answers with, to dapps and to its own callers: JSON-RPC 2.0,
 * EIP-1193 provider errors, CAIP-25 session errors and the CAIP-285 / CAIP-312 generic failure.
 */
export const WALLET_RPC_ERROR_CODES = {
  APPLICATION_ERROR: -32000,
  INTERNAL_ERROR: -32603,
  INVALID_PARAMS: -32602,
  METHOD_NOT_FOUND: -32601,
  RESOURCE_UNAVAILABLE: -32002,
  /** CAIP-285 / CAIP-312 "Unknown error": an unknown or missing session, told apart from nothing. */
  UNKNOWN_ERROR: 0,
  /** EIP-1193 "User Rejected Request". */
  USER_REJECTED: 4001,
  /** EIP-1193 "Unauthorized": not authorized by the session, or the wallet is locked. */
  UNAUTHORIZED: 4100,
  /** EIP-1193 "Unsupported Method". */
  UNSUPPORTED_METHOD: 4200,
  /** CAIP-25 "Requested networks are not supported". */
  UNSUPPORTED_CHAINS: 5100,
  /** CAIP-25 "Requested methods are not supported". */
  UNSUPPORTED_METHODS: 5101,
  /** CAIP-25 "Requested notifications are not supported". */
  UNSUPPORTED_NOTIFICATIONS: 5102,
} as const

export const WALLET_LOCKED_MESSAGE = 'Wallet is locked. Open the wallet and unlock it, then retry.'

export const WALLET_RPC_ERROR_REASONS = {
  ACCOUNT_MISMATCH: 'account_mismatch',
  ASSET_CHAIN_MISMATCH: 'asset_chain_mismatch',
  CONFIRMATION_UNAVAILABLE: 'confirmation_unavailable',
  INCOMPATIBLE_LOCAL_ROOT_ENTROPY: 'incompatible_local_root_entropy',
  IDENTITY_DERIVATION_FAILED: 'identity_derivation_failed',
  IDENTITY_ORIGIN_MISMATCH: 'identity_origin_mismatch',
  INTERNAL_ERROR: 'internal_error',
  INVALID_ASSET_ID: 'invalid_asset_id',
  INVALID_IDENTITY_PUBLIC_KEY: 'invalid_identity_public_key',
  INVALID_IDENTITY_REQUEST: 'invalid_identity_request',
  /** The Lightning request does not fit: an amount, an asset or the invoice itself. */
  INVALID_LIGHTNING_REQUEST: 'invalid_lightning_request',
  INVALID_LOCAL_ROOT_MATERIAL: 'invalid_local_root_material',
  INVALID_MANIFEST_REQUEST: 'invalid_manifest_request',
  INVALID_MESSAGE_SIGNING_REQUEST: 'invalid_message_signing_request',
  INVALID_PARAMS: 'invalid_params',
  INVALID_PSBT_REQUEST: 'invalid_psbt_request',
  INVALID_PSET_REQUEST: 'invalid_pset_request',
  INVALID_RAW_ASSET_ID: 'invalid_raw_asset_id',
  INVALID_TRANSFER_REQUEST: 'invalid_transfer_request',
  /** The account has no Lightning on the chain. */
  LIGHTNING_NOT_ENABLED: 'lightning_not_enabled',
  LIGHTNING_NOT_FOUND: 'lightning_not_found',
  /** A payment whose outcome is unknown: it may have gone out, so it is not tried again. */
  LIGHTNING_OUTCOME_UNKNOWN: 'lightning_outcome_unknown',
  LIGHTNING_PAYMENT_FAILED: 'lightning_payment_failed',
  /** The node or its service cannot do it now (waking, unreachable, another network). */
  LIGHTNING_UNAVAILABLE: 'lightning_unavailable',
  METHOD_NOT_FOUND: 'method_not_found',
  MISSING_LOCAL_ROOT_KEYRING: 'missing_local_root_keyring',
  NOT_IMPLEMENTED: 'not_implemented',
  RESOURCE_UNAVAILABLE: 'resource_unavailable',
  TRANSACTION_REFUSED: 'transaction_refused',
  UNAUTHORIZED: 'unauthorized',
  /** The method exists, but not for the account the request runs on. */
  UNSUPPORTED_ACCOUNT: 'unsupported_account',
  UNSUPPORTED_CHAIN: 'unsupported_chain',
  UNSUPPORTED_DESCRIPTOR_FORMAT: 'unsupported_descriptor_format',
  UNSUPPORTED_DESCRIPTOR_TYPE: 'unsupported_descriptor_type',
  UNSUPPORTED_MEMO: 'unsupported_memo',
  UNSUPPORTED_MESSAGE_SIGNING_PROTOCOL: 'unsupported_message_signing_protocol',
  UNSUPPORTED_METHOD: 'unsupported_method',
  /** The account group a call names is not (or no longer) in the wallet. */
  UNKNOWN_ACCOUNT_GROUP: 'unknown_account_group',
  UNKNOWN_SESSION: 'unknown_session',
  USER_REJECTED: 'user_rejected',
  WALLET_DESCRIPTOR_READ_FAILED: 'wallet_descriptor_read_failed',
  WALLET_DERIVATION_FAILED: 'wallet_derivation_failed',
  WALLET_MESSAGE_SIGNING_FAILED: 'wallet_message_signing_failed',
  WALLET_PSBT_SIGNING_FAILED: 'wallet_psbt_signing_failed',
  WALLET_PSET_BROADCAST_FAILED: 'wallet_pset_broadcast_failed',
  WALLET_PSET_SIGNING_FAILED: 'wallet_pset_signing_failed',
  WALLET_SYNC_FAILED: 'wallet_sync_failed',
  WALLET_TRANSFER_FAILED: 'wallet_transfer_failed',
  WALLET_UTXO_READ_FAILED: 'wallet_utxo_read_failed',
} as const

export type WalletRpcErrorCode =
  (typeof WALLET_RPC_ERROR_CODES)[keyof typeof WALLET_RPC_ERROR_CODES]

export type WalletRpcErrorReason =
  (typeof WALLET_RPC_ERROR_REASONS)[keyof typeof WALLET_RPC_ERROR_REASONS]

export type WalletRpcErrorData = {
  reason: WalletRpcErrorReason
  [key: string]: unknown
}

export class WalletRpcError extends Error {
  readonly code: WalletRpcErrorCode
  readonly data: WalletRpcErrorData

  constructor(
    code: WalletRpcErrorCode,
    message: string,
    reason: WalletRpcErrorReason,
    data?: unknown,
  ) {
    super(message)
    this.name = 'WalletRpcError'
    this.code = code
    this.data = createWalletRpcErrorData(reason, data)
  }
}

export class WalletRpcInvalidParamsError extends WalletRpcError {
  constructor(
    message: string,
    data?: unknown,
    reason: WalletRpcErrorReason = WALLET_RPC_ERROR_REASONS.INVALID_PARAMS,
  ) {
    super(WALLET_RPC_ERROR_CODES.INVALID_PARAMS, message, reason, data)
    this.name = 'WalletRpcInvalidParamsError'
  }
}

export class WalletRpcMethodNotFoundError extends WalletRpcError {
  constructor(method: string) {
    super(
      WALLET_RPC_ERROR_CODES.METHOD_NOT_FOUND,
      `Unsupported wallet RPC method: ${method}`,
      WALLET_RPC_ERROR_REASONS.METHOD_NOT_FOUND,
      {
        method,
      },
    )
    this.name = 'WalletRpcMethodNotFoundError'
  }
}

export class WalletRpcNotImplementedError extends WalletRpcError {
  constructor(method: string, message?: string) {
    super(
      WALLET_RPC_ERROR_CODES.APPLICATION_ERROR,
      message ?? `Wallet RPC method is not implemented: ${method}`,
      WALLET_RPC_ERROR_REASONS.NOT_IMPLEMENTED,
      {
        method,
      },
    )
    this.name = 'WalletRpcNotImplementedError'
  }
}

export class WalletRpcResourceUnavailableError extends WalletRpcError {
  constructor(
    message: string,
    data?: unknown,
    reason: WalletRpcErrorReason = WALLET_RPC_ERROR_REASONS.RESOURCE_UNAVAILABLE,
  ) {
    super(WALLET_RPC_ERROR_CODES.RESOURCE_UNAVAILABLE, message, reason, data)
    this.name = 'WalletRpcResourceUnavailableError'
  }
}

export class WalletRpcUnauthorizedError extends WalletRpcError {
  constructor(method: string, message?: string) {
    super(
      WALLET_RPC_ERROR_CODES.UNAUTHORIZED,
      message ?? `The dapp has not been granted permission for "${method}".`,
      WALLET_RPC_ERROR_REASONS.UNAUTHORIZED,
      { method },
    )
    this.name = 'WalletRpcUnauthorizedError'
  }
}

export class WalletRpcUnsupportedMethodError extends WalletRpcError {
  constructor(method: string, reason?: string) {
    super(
      WALLET_RPC_ERROR_CODES.UNSUPPORTED_METHOD,
      reason ?? `Unsupported method: ${method}`,
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_METHOD,
      {
        method,
      },
    )
    this.name = 'WalletRpcUnsupportedMethodError'
  }
}

export class WalletRpcUserRejectedError extends WalletRpcError {
  constructor(message = 'User rejected the request.') {
    super(WALLET_RPC_ERROR_CODES.USER_REJECTED, message, WALLET_RPC_ERROR_REASONS.USER_REJECTED)
    this.name = 'WalletRpcUserRejectedError'
  }
}

function createWalletRpcErrorData(
  reason: WalletRpcErrorReason,
  data?: unknown,
): WalletRpcErrorData {
  if (typeof data === 'undefined') {
    return { reason }
  }

  if (isRecord(data)) {
    return {
      ...data,
      reason,
    }
  }

  return {
    details: data,
    reason,
  }
}
