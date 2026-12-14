/**
 * Why a network could not be added or changed, so the app can tell the user what to do:
 * - `chain-exists`: the backend serves a network the wallet already has; edit that one instead.
 * - `chain-mismatch`: the edited backend serves another network than the one being edited.
 * - `backend-unreachable`: the backend did not tell which network it serves (offline, wrong URL,
 *   not an Esplora server).
 */
export type ChainSettingsErrorCode = 'backend-unreachable' | 'chain-exists' | 'chain-mismatch'

export class ChainSettingsError extends Error {
  readonly code: ChainSettingsErrorCode
  /** The network the backend serves, when it told. */
  readonly chainId?: string

  constructor(
    code: ChainSettingsErrorCode,
    message: string,
    { chainId, ...options }: ErrorOptions & { chainId?: string } = {},
  ) {
    super(message, options)
    this.name = 'ChainSettingsError'
    this.code = code
    if (chainId !== undefined) this.chainId = chainId
  }
}

export function isChainSettingsError(
  error: unknown,
  code?: ChainSettingsErrorCode,
): error is ChainSettingsError {
  return error instanceof ChainSettingsError && (code === undefined || error.code === code)
}
