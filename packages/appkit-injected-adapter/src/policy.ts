import type { Caip25CreateSessionResult, Caip25GetSessionResult } from './caip25'

export type MethodPolicy = Record<string, boolean>

/** The policy a wallet reports under its own scoped property, e.g. `jetty_methodPolicy`. */
export function readMethodPolicy(
  result: Caip25CreateSessionResult | Caip25GetSessionResult,
  chainId: string,
  property: string,
): MethodPolicy {
  const raw = result.scopedProperties?.[chainId]?.[property]
  if (typeof raw !== 'object' || raw === null) return {}

  const policy: MethodPolicy = {}
  for (const [method, silent] of Object.entries(raw)) {
    if (typeof silent === 'boolean') policy[method] = silent
  }

  return policy
}
