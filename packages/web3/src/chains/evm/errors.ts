import { BaseError, UserRejectedRequestError, type TransactionReceipt } from 'viem'

/** The transaction was mined but reverted. */
export class EvmTransactionRevertedError extends Error {
  override name = 'EvmTransactionRevertedError'
  readonly receipt: TransactionReceipt

  constructor(receipt: TransactionReceipt) {
    super(`Transaction ${receipt.transactionHash} reverted`)
    this.receipt = receipt
  }
}

/** The user rejected the request in the wallet. */
export function isEvmUserRejection(error: unknown): boolean {
  return (
    error instanceof BaseError &&
    error.walk(cause => cause instanceof UserRejectedRequestError) !== null
  )
}
