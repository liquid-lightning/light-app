/**
 * Why a vault operation failed, so the app can tell the user what to do:
 * - `vault-exists`: `create` found an existing vault; reset it first.
 * - `vault-missing`: `unlock` found no vault; onboard again.
 * - `meta-corrupt`: the meta record is unreadable; only a reset recovers.
 * - `data-key-missing`: the `SecureKeyStore` lost the data key (device restore, keychain wipe).
 * - `data-key-invalid`: the stored data key does not open this vault (wrong or damaged key).
 * - `locked`: item storage was used while locked, or after a lock/reset invalidated it.
 * - `item-corrupt`: an item record is malformed or fails authentication (tampered ciphertext).
 */
export type SecureVaultErrorCode =
  | 'data-key-invalid'
  | 'data-key-missing'
  | 'item-corrupt'
  | 'locked'
  | 'meta-corrupt'
  | 'vault-exists'
  | 'vault-missing'

export class SecureVaultError extends Error {
  readonly code: SecureVaultErrorCode

  constructor(code: SecureVaultErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'SecureVaultError'
    this.code = code
  }
}

export function isSecureVaultError(
  error: unknown,
  code?: SecureVaultErrorCode,
): error is SecureVaultError {
  return error instanceof SecureVaultError && (code === undefined || error.code === code)
}
