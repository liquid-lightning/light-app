/** A transaction flow was submitted while another one is still active. */
export class TransactionFlowBusyError extends Error {
  override name = 'TransactionFlowBusyError'

  constructor() {
    super('Another transaction flow is already active')
  }
}

/**
 * The user cancelled an active transaction flow. When a step had failed before
 * the cancellation, that failure is preserved as `cause`.
 */
export class TransactionFlowCancelledError extends Error {
  override name = 'TransactionFlowCancelledError'

  constructor(options?: ErrorOptions) {
    super('Transaction flow cancelled', options)
  }
}
