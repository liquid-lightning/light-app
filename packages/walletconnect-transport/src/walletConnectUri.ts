import { SIGN_CLIENT_PROTOCOL, SIGN_CLIENT_VERSION } from '@walletconnect/sign-client'
import type { EngineTypes } from '@walletconnect/types'
import { isExpired, parseUri } from '@walletconnect/utils'

/**
 * Whether `value` is a WalletConnect pairing URI the SDK can pair with (EIP-1328): the `wc` scheme,
 * version 2, a topic, a symmetric key and a relay protocol, and not expired. `parseUri` strips the
 * scheme without checking it, so the scheme is checked here.
 */
export function isWalletConnectUri(value: string): boolean {
  if (!value.startsWith(`${SIGN_CLIENT_PROTOCOL}:`)) return false

  let uri: EngineTypes.UriParameters

  try {
    uri = parseUri(value)
  } catch {
    // Not decodable as a URI.
    return false
  }

  return (
    uri.version === SIGN_CLIENT_VERSION &&
    Boolean(uri.topic) &&
    Boolean(uri.symKey) &&
    Boolean(uri.relay?.protocol) &&
    (uri.expiryTimestamp === undefined || !isExpired(uri.expiryTimestamp))
  )
}
