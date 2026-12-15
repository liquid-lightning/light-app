import type { EmberError, EmberError_Tags } from '@repo/liquid-native'

import { LightningError, type LightningErrorCode } from '../../../../lightning/errors'
import type { LiquidNative } from '../../../../ports'

type EmberErrorTag = `${EmberError_Tags}`

/**
 * The contract's code for each `EmberError` variant (plan §7.14). `InvalidCertificate`: the
 * device's certificate or key, on a node connection. `InvalidUri`: the endpoint cannot be reached.
 * `DeadlineExceeded` is the client's own timeout: the call may have reached the node, so its
 * outcome is unknown (`transport`); only ember's `Unavailable` means it was never forwarded.
 */
const EMBER_ERROR_CODES: Record<EmberErrorTag, LightningErrorCode> = {
  DeadlineExceeded: 'transport',
  FailedPrecondition: 'invalid-state',
  Internal: 'provider',
  InvalidArgument: 'invalid-request',
  InvalidCertificate: 'credentials',
  InvalidMnemonic: 'provider',
  InvalidUri: 'transport',
  NotFound: 'not-found',
  Other: 'provider',
  PermissionDenied: 'credentials',
  ResourceExhausted: 'service-full',
  Transport: 'transport',
  Unauthenticated: 'credentials',
  Unavailable: 'unavailable',
}

export type EmberErrors = Pick<LiquidNative, 'EmberError'>

/** The `EmberError` `error` is, or null for any other value. */
export function emberErrorOf({ EmberError }: EmberErrors, error: unknown): EmberError | null {
  return EmberError.instanceOf(error) ? error : null
}

/**
 * Runs a native call; an `EmberError` rejects as the `LightningError` of its variant (`codes`
 * first), with the native error as its cause. Any other failure rejects as is.
 */
export async function emberCall<T>(
  native: EmberErrors,
  run: () => Promise<T>,
  codes: Partial<Record<EmberErrorTag, LightningErrorCode>> = {},
): Promise<T> {
  try {
    return await run()
  } catch (error) {
    const ember = emberErrorOf(native, error)

    if (!ember) throw error

    throw new LightningError(
      codes[ember.tag] ?? EMBER_ERROR_CODES[ember.tag],
      `${ember.tag}: ${ember.inner.msg}`,
      { cause: ember },
    )
  }
}
