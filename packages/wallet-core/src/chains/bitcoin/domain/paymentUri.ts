import { parseUnits } from '../../../shared/formatters'
import { readPaymentUriParts } from '../../../wallet/paymentUri'
import { BITCOIN_NATIVE_ASSET } from './BitcoinAsset'

const BITCOIN_URI_SCHEME = /^bitcoin:/iu
/** Parameters that must not appear twice (with `req-pop` refused anyway, as a `req-` one). */
const SINGLE_PARAMETERS = ['amount', 'label', 'message', 'pop'] as const
/**
 * BIP-321 segwit payment instructions, keyed by their address's human-readable part: mainnet,
 * the test networks, regtest.
 */
const SEGWIT_INSTRUCTION_KEYS = ['bc', 'tb', 'bcrt'] as const

/** A Bitcoin payment request as written: `amount` in sats. */
export type BitcoinPaymentUri = {
  /** The on-chain addresses it may be paid to, the one to prefer first. */
  addresses: string[]
  amount?: string
  label?: string
  /** A BOLT 11 invoice the request also offers; this wallet pays on-chain. */
  lightning?: string
  message?: string
}

/**
 * A bare address, or a BIP-21 / BIP-321 `bitcoin:` URI (`amount` in BTC, `label`, `message`,
 * `lightning`, and `bc` / `tb` / `bcrt` segwit instructions). Null for a URI this wallet cannot
 * pay as written: a required (`req-`) parameter (it implements none), a repeated `amount`,
 * `label`, `message` or `pop`, an amount that is not decimal BTC, a segwit instruction whose
 * address does not have its key's prefix, malformed percent-encoding, or no on-chain address.
 */
export function readBitcoinPaymentUri(text: string): BitcoinPaymentUri | null {
  const value = text.trim()

  if (!BITCOIN_URI_SCHEME.test(value)) return { addresses: [value] }

  const parts = readPaymentUriParts(value, SINGLE_PARAMETERS)

  if (!parts) return null

  const { body, params, read } = parts
  const instructions: string[] = []

  for (const [key, address] of params) {
    if (!(SEGWIT_INSTRUCTION_KEYS as readonly string[]).includes(key)) continue

    if (!address.toLowerCase().startsWith(`${key}1`)) return null

    instructions.push(address)
  }

  const addresses = body === '' ? instructions : [body, ...instructions]
  const amountText = read('amount')
  const amount =
    amountText === undefined ? undefined : parseUnits(amountText, BITCOIN_NATIVE_ASSET.decimals)

  if (addresses.length === 0 || amount === null) return null

  const label = read('label')
  const lightning = read('lightning')
  const message = read('message')

  return {
    addresses,
    ...(amount === undefined ? {} : { amount }),
    ...(label === undefined ? {} : { label }),
    ...(lightning === undefined ? {} : { lightning }),
    ...(message === undefined ? {} : { message }),
  }
}
