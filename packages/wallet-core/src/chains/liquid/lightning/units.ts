import type { Msat } from '../../../lightning/contract'
import { LightningError } from '../../../lightning/errors'
import { readMsat } from '../../../lightning/msat'

/**
 * Lightning amounts are msat. On Liquid one base unit of any asset is 1000 msat: a satoshi of
 * L-BTC, or the smallest unit of an issued asset (plan §3.4). The wallet's amounts are base units.
 */
export const MSAT_PER_BASE_UNIT = 1000n

/** Whether `msat` is a whole number of base units. */
export function isWholeBaseUnits(msat: Msat): boolean {
  return readMsat(msat, 'Amount in msat') % MSAT_PER_BASE_UNIT === 0n
}

/**
 * `msat` in base units (sats for L-BTC), exactly: rejects with `invalid-request` when it is not
 * whole, as the calls taking sats or base units (`Withdraw`, `SendAsset`) move no fraction.
 */
export function msatToBaseUnits(msat: Msat): string {
  const amount = readMsat(msat, 'Amount in msat')

  if (amount % MSAT_PER_BASE_UNIT !== 0n) {
    throw new LightningError('invalid-request', `Not a whole number of base units: ${msat} msat`)
  }

  return (amount / MSAT_PER_BASE_UNIT).toString()
}
