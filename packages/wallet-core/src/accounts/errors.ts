import type { WalletId } from './account-registry/model/identifiers'

/** The recovery phrase being imported is already on the device, as the wallet `walletId`. */
export class RecoveryPhraseExistsError extends Error {
  readonly walletId: WalletId

  constructor(walletId: WalletId) {
    super('This recovery phrase is already in the wallet.')
    this.name = 'RecoveryPhraseExistsError'
    this.walletId = walletId
  }
}

export function isRecoveryPhraseExistsError(error: unknown): error is RecoveryPhraseExistsError {
  return error instanceof RecoveryPhraseExistsError
}
