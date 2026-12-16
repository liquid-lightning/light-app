/**
 * Why a Lightning operation failed. Providers reject with these too, so the core reads codes,
 * never messages:
 * - `not-available`: no Lightning service for the chain.
 * - `not-enabled`: the account has no Lightning on the chain.
 * - `invalid-request`: the input does not fit the request (amount, asset, options).
 * - `invalid-state`: the node is not in the state the operation needs.
 * - `wrong-network`: the service runs another network than the chain.
 * - `credentials`: the provider rejected this device's credentials, renewed ones too.
 * - `unavailable`: the node did not answer in time (often still waking).
 * - `transport`: the service could not be reached.
 * - `service-full`: the service takes no new nodes.
 * - `not-found`: the provider has no such node or item.
 * - `payment-failed`: the payment did not go through.
 * - `provider`: any other provider failure.
 */
export type LightningErrorCode =
  | 'credentials'
  | 'invalid-request'
  | 'invalid-state'
  | 'not-available'
  | 'not-enabled'
  | 'not-found'
  | 'payment-failed'
  | 'provider'
  | 'service-full'
  | 'transport'
  | 'unavailable'
  | 'wrong-network'

export class LightningError extends Error {
  readonly code: LightningErrorCode

  constructor(code: LightningErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'LightningError'
    this.code = code
  }
}

/** Rejections of keyed money moves after which the money may have moved; see `markOutcomeUnknown`. */
const outcomeUnknown = new WeakSet<object>()

/**
 * Marks `error`, as rejected by a keyed Lightning money move after its hand-over, as one after
 * which the money may have moved. The error stays as thrown: only its identity is remembered.
 */
export function markOutcomeUnknown(error: unknown): void {
  if (typeof error === 'object' && error !== null) outcomeUnknown.add(error)
}

/**
 * Whether a Lightning money move (`pay` of a BOLT12 request, `topUp`, `withdraw`, `openChannel`,
 * `advanced.nodeSend`, `advanced.topUpFeeBalance`) rejected with `error` after handing the move
 * over, so the money may have moved: its idempotency key stays bound and a retry with it rejects
 * the same way. False for a rejection before the hand-over (the node not running yet, a bad
 * input), which moved nothing.
 */
export function isLightningOutcomeUnknown(error: unknown): boolean {
  return typeof error === 'object' && error !== null && outcomeUnknown.has(error)
}

export function isLightningError(
  error: unknown,
  code?: LightningErrorCode,
): error is LightningError {
  return error instanceof LightningError && (code === undefined || error.code === code)
}
