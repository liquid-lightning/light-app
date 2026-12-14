import type { DappRequester, DappVerification } from '@repo/wallet-core'
import type { CoreTypes, Verify } from '@walletconnect/types'

const VERIFICATION_BY_VALIDATION: Record<
  Verify.Context['verified']['validation'],
  DappVerification
> = {
  INVALID: 'mismatch',
  UNKNOWN: 'unverified',
  VALID: 'verified',
}

/** The Verify API flagged the requester as malicious: refuse it without asking the user. */
export function isFlaggedScam(verifyContext: Verify.Context | undefined): boolean {
  return verifyContext?.verified.isScam === true
}

/**
 * Who asks, from the Verify API context and the dApp's own metadata. The origin is the verified
 * one when the Verify API returned it, else the URL the dApp claims; the core accepts only http(s).
 * Without a Verify context (a proposal restored from the SDK store) the requester is unverified.
 */
export function requesterOf(
  verifyContext: Verify.Context | undefined,
  metadata: CoreTypes.Metadata | undefined,
): DappRequester {
  const verified = verifyContext?.verified
  const name = metadata?.name
  // Peer metadata is whatever the dApp sent; `icons` may be missing despite its type.
  const iconUrl = metadata?.icons?.[0]

  return {
    origin: verified?.origin || (metadata?.url ?? ''),
    verification: (verified && VERIFICATION_BY_VALIDATION[verified.validation]) ?? 'unverified',
    ...(name ? { name } : {}),
    ...(iconUrl ? { iconUrl } : {}),
  }
}
