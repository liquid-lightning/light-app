import { z } from 'zod'

import type { Msat, PaymentInputInvalidReason } from '../../../lightning/contract'
import { base64ToBytes } from '../../../shared/base64'
import { bytesToUtf8 } from '../../../shared/bytes'
import { isRecord } from '../../../shared/guards'

/** The native asset as a wrapped invoice names it. */
export const WRAPPED_NATIVE_ASSET = 'lbtc'

/**
 * An asset invoice: a BOLT11 for the payment hash, wrapped with the asset and amount BOLT11 cannot
 * carry. `asset` is `lbtc` or a 64-hex asset id (lowercase); `amountMsat` is exact.
 */
export type WrappedAssetInvoice = {
  bolt11: string
  paymentHash: string
  asset: string
  amountMsat: Msat
}

const HEX_64 = /^[0-9a-f]{64}$/i
const U64_MAX = 2n ** 64n - 1n
const BASE64URL = /^[A-Za-z0-9_-]+$/

const wrapperSchema = z.object({
  // Not `.int()`: it stops at 2^53, and msat amounts go up to 2^64 - 1.
  amount_msat: z.number().positive().refine(Number.isInteger),
  asset: z.union([z.literal(WRAPPED_NATIVE_ASSET), z.string().regex(HEX_64)]),
  bolt11: z.string().min(1),
  payment_hash: z.string().regex(HEX_64),
  v: z.literal(1),
})

function decodeBase64Url(text: string): string | null {
  if (!BASE64URL.test(text) || text.length % 4 === 1) return null

  try {
    const base64 = text.replaceAll('-', '+').replaceAll('_', '/')

    return bytesToUtf8(
      base64ToBytes(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')),
    )
  } catch {
    return null
  }
}

/**
 * `amount_msat` exactly as written: JSON numbers past 2^53 lose digits once parsed, so a large
 * amount is read from the text.
 */
function exactAmount(json: string, parsed: number): string | null {
  const amount = Number.isSafeInteger(parsed)
    ? String(parsed)
    : /"amount_msat"\s*:\s*([1-9][0-9]*)\s*[,}]/.exec(json)?.[1]

  return amount !== undefined && BigInt(amount) <= U64_MAX ? amount : null
}

/**
 * Reads a wrapped asset invoice: base64url (no padding) of JSON
 * `{ v: 1, bolt11, payment_hash, asset, amount_msat }`. `null` when the text is not base64url of a
 * JSON object at all (so it is something else); otherwise the invoice or why it is not valid. The
 * BOLT11 inside is not checked here.
 */
export function readWrappedAssetInvoice(
  text: string,
): { invoice: WrappedAssetInvoice } | { invalid: PaymentInputInvalidReason } | null {
  const json = decodeBase64Url(text)

  if (json === null || !json.trimStart().startsWith('{')) return null

  let value: unknown

  try {
    value = JSON.parse(json)
  } catch {
    return { invalid: 'bad-json' }
  }

  if (!isRecord(value) || Array.isArray(value)) return { invalid: 'bad-json' }

  if (value.v !== 1) return { invalid: 'bad-version' }

  const parsed = wrapperSchema.safeParse(value)

  if (!parsed.success) return { invalid: 'bad-fields' }

  const amountMsat = exactAmount(json, parsed.data.amount_msat)

  if (amountMsat === null) return { invalid: 'bad-fields' }

  return {
    invoice: {
      amountMsat,
      asset: parsed.data.asset.toLowerCase(),
      bolt11: parsed.data.bolt11,
      paymentHash: parsed.data.payment_hash.toLowerCase(),
    },
  }
}
