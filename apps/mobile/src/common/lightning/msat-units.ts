import {
  formatUnits,
  type LightningAsset,
  MSAT_PER_BASE_UNIT,
  type Msat,
  parseUnits,
} from '@repo/wallet-core'

import type { LightningDisplayUnit } from '@/store/modules/lightning-display-unit'

/** What converting an amount needs to know of its asset. */
export type MsatAsset = Pick<LightningAsset, 'isNative' | 'precision'>

// Lightning carries every asset in msat, 1000 per base unit (light-app `Format.kt`).
const MSAT_DECIMALS = 3
const U64_MAX = 2n ** 64n - 1n
// A provider rate (`ratePpm`) is msat of one asset per 1,000,000 msat of another.
const RATE_PPM_SCALE = 1_000_000n

/** A wallet amount (base units: sats, an asset's smallest unit) in msat. */
export function baseUnitsToMsat(baseUnits: string): Msat {
  return (BigInt(baseUnits) * MSAT_PER_BASE_UNIT).toString()
}

/** `msat` of an asset in the other asset of a provider rate (light-app `MainTab.kt:348`). */
function msatAtRate(msat: Msat, ratePpm: string): Msat {
  return ((BigInt(msat) * BigInt(ratePpm)) / RATE_PPM_SCALE).toString()
}

/** One whole unit of `asset` (one whole native coin, 1 USDt) in the other asset of a provider rate: its price. */
export function priceAtRate(asset: MsatAsset, ratePpm: string): Msat {
  return msatAtRate(baseUnitsToMsat((10n ** BigInt(asset.precision)).toString()), ratePpm)
}

/**
 * How an amount field reads in `unit`: how many decimals it takes and how many
 * msat its last digit is worth. light-app takes whole sats and whole msat, and
 * whole coins and issued assets down to one msat and one base unit.
 */
export function amountInputScale(
  asset: MsatAsset,
  unit: LightningDisplayUnit,
): { decimals: number; msatPerUnit: bigint } {
  if (!asset.isNative) return { decimals: asset.precision, msatPerUnit: MSAT_PER_BASE_UNIT }

  switch (unit) {
    case 'sat':
      return { decimals: 0, msatPerUnit: MSAT_PER_BASE_UNIT }
    case 'msat':
      return { decimals: 0, msatPerUnit: 1n }
    case 'btc':
      return { decimals: asset.precision + MSAT_DECIMALS, msatPerUnit: 1n }
  }
}

/**
 * `msat` as base units and decimals for the app's unit formatter, by
 * light-app's rules: sats and whole coins stop at whole sats and issued assets at
 * whole base units, truncated; `full` keeps the msat ("0.312 sats").
 */
export function msatDisplayUnits(
  msat: Msat,
  asset: MsatAsset,
  unit: LightningDisplayUnit,
  full: boolean,
): { amount: string; decimals: number } {
  const baseUnits = (BigInt(msat) / MSAT_PER_BASE_UNIT).toString()

  if (!asset.isNative) return { amount: baseUnits, decimals: asset.precision }

  switch (unit) {
    case 'sat':
      return full ? { amount: msat, decimals: MSAT_DECIMALS } : { amount: baseUnits, decimals: 0 }
    case 'msat':
      return { amount: msat, decimals: 0 }
    case 'btc':
      return full
        ? { amount: msat, decimals: asset.precision + MSAT_DECIMALS }
        : { amount: baseUnits, decimals: asset.precision }
  }
}

/**
 * An amount typed in `unit` as msat; null when it is malformed, finer than
 * the unit takes, or beyond a u64. Spaces (light-app's grouping) are ignored.
 */
export function parseMsat(
  input: string,
  asset: MsatAsset,
  unit: LightningDisplayUnit,
): Msat | null {
  const { decimals, msatPerUnit } = amountInputScale(asset, unit)
  const units = parseUnits(input.replace(/\s/gu, ''), decimals)

  if (units === null) return null

  const msat = BigInt(units) * msatPerUnit

  return msat > U64_MAX ? null : msat.toString()
}

/** `msat` as an amount field holds it in `unit`: ungrouped, cut to what the field takes. */
export function msatInputText(msat: Msat, asset: MsatAsset, unit: LightningDisplayUnit): string {
  const { decimals, msatPerUnit } = amountInputScale(asset, unit)

  return formatUnits(BigInt(msat) / msatPerUnit, decimals)
}
