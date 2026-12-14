import { dappAuthorizationErrors } from './errors'

/** The requester's origin, normalized; only an http(s) origin may hold a session. */
export function requireHttpOrigin(origin: string): string {
  let url: URL

  try {
    url = new URL(origin)
  } catch (error) {
    throw dappAuthorizationErrors.unauthorized(`"${origin}" is not a dapp origin.`, undefined, {
      cause: error,
    })
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw dappAuthorizationErrors.unauthorized(`"${origin}" is not an http(s) dapp origin.`)
  }

  return url.origin
}
