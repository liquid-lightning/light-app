import {
  WALLET_LOCKED_MESSAGE,
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
  WalletRpcUserRejectedError,
} from '../wallet-rpc/errors'

/** CAIP-27's example message for a method or chain the session does not authorize (4100). */
export const CAIP27_UNAUTHORIZED_MESSAGE =
  'The requested account and/or method has not been authorized by the user.'

/** CAIP-285 / CAIP-312 generic failure message. */
const UNKNOWN_ERROR_MESSAGE = 'Unknown error'

/** The errors the dApp core rejects with, from the wallet's one code table. */
export const dappErrors = {
  invalidParams: (message: string, data?: unknown) =>
    new WalletRpcInvalidParamsError(message, data),
  /** EIP-1193 4100 while the wallet is locked. */
  locked: () =>
    new WalletRpcError(
      WALLET_RPC_ERROR_CODES.UNAUTHORIZED,
      WALLET_LOCKED_MESSAGE,
      WALLET_RPC_ERROR_REASONS.UNAUTHORIZED,
    ),
  unauthorized: (message: string) =>
    new WalletRpcError(
      WALLET_RPC_ERROR_CODES.UNAUTHORIZED,
      message,
      WALLET_RPC_ERROR_REASONS.UNAUTHORIZED,
    ),
  /** CAIP-285 / CAIP-312: an unknown or missing session, with nothing more said. */
  unknownSession: () =>
    new WalletRpcError(
      WALLET_RPC_ERROR_CODES.UNKNOWN_ERROR,
      UNKNOWN_ERROR_MESSAGE,
      WALLET_RPC_ERROR_REASONS.UNKNOWN_SESSION,
    ),
  /** CAIP-25 5100. */
  unsupportedChains: (chainIds: readonly string[]) =>
    new WalletRpcError(
      WALLET_RPC_ERROR_CODES.UNSUPPORTED_CHAINS,
      'Requested networks are not supported',
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_CHAIN,
      { chainIds },
    ),
  /** CAIP-25 5101. */
  unsupportedMethods: (methods: readonly string[]) =>
    new WalletRpcError(
      WALLET_RPC_ERROR_CODES.UNSUPPORTED_METHODS,
      'Requested methods are not supported',
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_METHOD,
      { methods },
    ),
  userRejected: (message: string) => new WalletRpcUserRejectedError(message),
}
