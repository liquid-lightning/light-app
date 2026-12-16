import { readPaymentUriParts } from '../../../wallet/paymentUri'

/** BIP21-style Liquid payment URIs: mainnet's scheme and the test networks'. */
const LIQUID_URI_SCHEME = /^(liquidnetwork|liquidtestnet):/iu
const RAW_ASSET_ID = /^[0-9a-f]{64}$/iu
/** Parameters that must not appear twice. */
const SINGLE_PARAMETERS = ['amount', 'assetid', 'label', 'message'] as const

/** A Liquid payment request as written: `amount` is a decimal in the units of `rawAssetId`. */
export type LiquidPaymentUri = {
  address: string
  amount?: string
  label?: string
  lightning?: string
  message?: string
  rawAssetId?: string
}

/**
 * A bare address, or a `liquidnetwork:` / `liquidtestnet:` URI (`amount`, `assetid`, `label`,
 * `message`, `lightning`). Null for a URI this wallet cannot pay as written (`readPaymentUriParts`),
 * or with a malformed asset id, or an amount without its asset id (its units would be unknown).
 */
export function readLiquidPaymentUri(text: string): LiquidPaymentUri | null {
  const value = text.trim()

  if (!LIQUID_URI_SCHEME.test(value)) return { address: value }

  const parts = readPaymentUriParts(value, SINGLE_PARAMETERS)

  if (!parts) return null

  const { body: address, read } = parts
  const amount = read('amount')
  const assetId = read('assetid')

  if (assetId !== undefined && !RAW_ASSET_ID.test(assetId)) return null
  if (amount !== undefined && assetId === undefined) return null

  const label = read('label')
  const lightning = read('lightning')
  const message = read('message')

  return {
    address,
    ...(amount === undefined ? {} : { amount }),
    ...(label === undefined ? {} : { label }),
    ...(lightning === undefined ? {} : { lightning }),
    ...(message === undefined ? {} : { message }),
    ...(assetId === undefined ? {} : { rawAssetId: assetId.toLowerCase() }),
  }
}
