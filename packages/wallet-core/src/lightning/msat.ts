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

/**
 * Lightning amounts are msat; one on-chain base unit is 1000 msat, as a satoshi is. The provider's
 * issued assets keep the same scale: one smallest unit of an asset is 1000 msat.
 */
export const MSAT_PER_BASE_UNIT = 1000n

/** Whether `msat` is a whole number of base units. */
export function isWholeBaseUnits(msat: Msat): boolean {
  return readMsat(msat, 'Amount in msat') % MSAT_PER_BASE_UNIT === 0n
}

/**
 * `msat` in base units, exactly: rejects with `invalid-request` when it is not whole, as the calls
 * taking base units (on-chain sends) move no fraction.
 */
export function msatToBaseUnits(msat: Msat): string {
  const amount = readMsat(msat, 'Amount in msat')

  if (amount % MSAT_PER_BASE_UNIT !== 0n) {
    throw new LightningError('invalid-request', `Not a whole number of base units: ${msat} msat`)
  }

  return (amount / MSAT_PER_BASE_UNIT).toString()
}
