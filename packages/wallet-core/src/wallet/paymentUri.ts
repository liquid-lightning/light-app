/** A parameter the payer must understand to pay (BIP-21; BIP-321 "Forward compatibility"). */
const REQUIRED_PARAMETER_PREFIX = 'req-'

/** A BIP-21-style payment URI split up: what follows its scheme, before and after the `?`. */
export type PaymentUriParts = {
  /** The address part (may be empty). */
  body: string
  /** The query's parameters in order: keys lowercased (they are case-insensitive), values decoded. */
  params: readonly (readonly [key: string, value: string])[]
  /** The value of the parameter `key` (lowercase); undefined when absent. */
  read: (key: string) => string | undefined
}

/**
 * A `<scheme>:<body>?<query>` payment URI (BIP-21, BIP-321, and Liquid's `liquidnetwork:`)
 * split into its body and its query, values percent-decoded (RFC 3986: a `+` is a plus). Null
 * for a URI the wallet cannot pay as written: a parameter that does not decode, a required
 * (`req-`) parameter (the wallet implements none), or one of `singleParameters` given twice.
 */
export function readPaymentUriParts(
  uri: string,
  singleParameters: readonly string[],
): PaymentUriParts | null {
  const rest = uri.slice(uri.indexOf(':') + 1)
  const queryAt = rest.indexOf('?')
  const params: [string, string][] = []

  for (const part of queryAt === -1 ? [] : rest.slice(queryAt + 1).split('&')) {
    if (part === '') continue

    const equalsAt = part.indexOf('=')
    const rawKey = equalsAt === -1 ? part : part.slice(0, equalsAt)
    const rawValue = equalsAt === -1 ? '' : part.slice(equalsAt + 1)

    try {
      params.push([decodeURIComponent(rawKey).toLowerCase(), decodeURIComponent(rawValue)])
    } catch {
      // Malformed percent-encoding: the URI does not say what it asks for.
      return null
    }
  }

  if (params.some(([key]) => key.startsWith(REQUIRED_PARAMETER_PREFIX))) return null

  if (singleParameters.some(single => params.filter(([key]) => key === single).length > 1)) {
    return null
  }

  return {
    body: queryAt === -1 ? rest : rest.slice(0, queryAt),
    params,
    read: key => params.find(([name]) => name === key)?.[1],
  }
}
