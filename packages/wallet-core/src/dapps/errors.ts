export const DAPP_AUTHORIZATION_ERROR_CODES = {
  INVALID_PARAMS: -32602,
  UNAUTHORIZED: 4100, // no / expired session for the requested method
  UNRECOGNIZED_CHAIN: 4902, // wallet_switchChain to an unknown chain; call wallet_addChain first
  UNSUPPORTED_SCOPES: 5100, // none of the requested CAIP-25 scopes are supported
  USER_REJECTED: 4001,
  WALLET_LOCKED: 4900, // EIP-1193 "disconnected"; used while the wallet is locked
} as const

export type DappAuthorizationErrorCode =
  (typeof DAPP_AUTHORIZATION_ERROR_CODES)[keyof typeof DAPP_AUTHORIZATION_ERROR_CODES]

export class DappAuthorizationError extends Error {
  readonly code: DappAuthorizationErrorCode
  readonly data?: unknown

  constructor(
    code: DappAuthorizationErrorCode,
    message: string,
    data?: unknown,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'DappAuthorizationError'
    this.code = code
    this.data = data
  }
}

const factory =
  (code: DappAuthorizationErrorCode) =>
  (message: string, data?: unknown, options?: ErrorOptions): DappAuthorizationError =>
    new DappAuthorizationError(code, message, data, options)

export const dappAuthorizationErrors = {
  invalidParams: factory(DAPP_AUTHORIZATION_ERROR_CODES.INVALID_PARAMS),
  unauthorized: factory(DAPP_AUTHORIZATION_ERROR_CODES.UNAUTHORIZED),
  unrecognizedChain: factory(DAPP_AUTHORIZATION_ERROR_CODES.UNRECOGNIZED_CHAIN),
  unsupportedScopes: factory(DAPP_AUTHORIZATION_ERROR_CODES.UNSUPPORTED_SCOPES),
  userRejected: factory(DAPP_AUTHORIZATION_ERROR_CODES.USER_REJECTED),
  walletLocked: factory(DAPP_AUTHORIZATION_ERROR_CODES.WALLET_LOCKED),
}

export const WALLET_LOCKED_MESSAGE = 'Wallet is locked. Open the wallet and unlock it, then retry.'
