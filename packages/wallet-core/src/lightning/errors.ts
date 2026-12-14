/**
 * Why a Lightning operation failed. Providers reject with these too, so the core reads codes,
 * never messages:
 * - `not-available`: no Lightning service for the chain.
 * - `not-enabled`: the account has no Lightning on the chain.
 * - `invalid-request`: the input does not fit the request (amount, asset, options).
 * - `invalid-state`: the node is not in the state the operation needs.
 * - `wrong-network`: the service runs another network than the chain.
 * - `credentials`: the provider rejected this device's credentials.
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

export function isLightningError(
  error: unknown,
  code?: LightningErrorCode,
): error is LightningError {
  return error instanceof LightningError && (code === undefined || error.code === code)
}
