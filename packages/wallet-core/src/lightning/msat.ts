import type { Msat } from './contract'
import { LightningError } from './errors'

const U64_MAX = 2n ** 64n - 1n
const DECIMAL = /^(0|[1-9][0-9]*)$/

/** `value` as msat: a u64 decimal string, as Lightning carries them. Else `invalid-request`. */
export function readMsat(value: Msat, what: string): bigint {
  if (!DECIMAL.test(value)) {
    throw new LightningError('invalid-request', `${what} is not a decimal integer: ${value}`)
  }

  const amount = BigInt(value)

  if (amount > U64_MAX) throw new LightningError('invalid-request', `${what} is out of range`)

  return amount
}
