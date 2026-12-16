import type { Signature } from '@solana/kit'

/** The transaction landed on chain and failed. */
export class SolanaTransactionFailedError extends Error {
  override name = 'SolanaTransactionFailedError'
  readonly signature: Signature
  readonly transactionError: unknown

  constructor(signature: Signature, transactionError: unknown) {
    super(`Transaction ${signature} failed`)
    this.signature = signature
    this.transactionError = transactionError
  }
}
