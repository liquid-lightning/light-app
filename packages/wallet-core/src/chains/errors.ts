/**
 * Why a network could not be added or changed, so the app can tell the user what to do:
 * - `chain-exists`: the backend serves a network the wallet already has; edit that one instead.
 * - `chain-mismatch`: the edited backend serves another network than the one being edited.
 * - `backend-unreachable`: the backend did not tell which network it serves (offline, wrong URL,
 *   not an Esplora server).
 * - `wrong-family`: the backend serves a network of another family than the one being added (a
 *   Bitcoin backend added as a Liquid network, a Liquid one added as a Bitcoin network).
 * - `network-mismatch`: the backend serves another kind of network than the settings name (a
 *   signet backend added as mainnet), or a network the wallet does not know; `chainId` names the
 *   network it serves.
 */
export type ChainSettingsErrorCode =
  | 'backend-unreachable'
  | 'chain-exists'
  | 'chain-mismatch'
  | 'network-mismatch'
  | 'wrong-family'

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
