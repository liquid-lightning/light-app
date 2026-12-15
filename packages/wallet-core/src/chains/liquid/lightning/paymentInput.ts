import type { ParseAddressResult } from '../../../accounts/types'
import type { DecodedBolt11, PaymentInput } from '../../../lightning/contract'
import { isLightningError } from '../../../lightning/errors'
import { readWrappedAssetInvoice, WRAPPED_NATIVE_ASSET } from './assetInvoice'
import { isWholeBaseUnits } from './units'

export type ReadLiquidPaymentInputDependencies = {
  /** The chain's BOLT11 prefix: `lnex` (Liquid), `lntex` (testnet), `lnert` (regtest). */
  invoicePrefix: string
  nativeRawAssetId: string
  /** The account's address rules on the chain. */
  parseAddress: (value: string) => Promise<ParseAddressResult>
  decode: (request: string) => Promise<DecodedBolt11>
}

/** `ln` + currency + optional amount, `1`, then bech32 data: a BOLT11 of some network. */
const BOLT11_SHAPE = /^ln[a-z]+[0-9]*[munp]?1[02-9ac-hj-np-z]+$/
const LIGHTNING_ADDRESS = /^[^@]+@[^@]+\.[^@]+$/
/** BOLT12 offers (`lno`), invoice requests (`lnr`) and invoices (`lni`). */
const BOLT12 = /^ln[oir]1/
const URI_WITH_LIGHTNING = /^(liquidnetwork|bitcoin):/i
const LIGHTNING_URI = /^lightning:/i

/** Whitespace out, URI schemes off, Lightning strings lowercased (QR codes uppercase them). */
function normalise(text: string): string {
  let value = text.replace(/\s+/g, '')

  if (LIGHTNING_URI.test(value)) {
    value = value.slice('lightning:'.length)
  } else if (URI_WITH_LIGHTNING.test(value)) {
    const query = value.slice(value.indexOf('?') + 1)
    const lightning = value.includes('?')
      ? [...new URLSearchParams(query)].find(([key]) => key.toLowerCase() === 'lightning')?.[1]
      : undefined

    if (lightning) value = lightning
  }

  return /^ln/i.test(value) ? value.toLowerCase() : value
}

async function decodeOrInvalid(
  decode: ReadLiquidPaymentInputDependencies['decode'],
  request: string,
): Promise<DecodedBolt11 | null> {
  try {
    return await decode(request)
  } catch (error) {
    if (isLightningError(error, 'invalid-request')) return null

    throw error
  }
}

/**
 * Classifies one Send field's text on a Liquid chain (plan §7.6): an address, a BOLT11 of the
 * chain, a wrapped asset invoice whose BOLT11 agrees with its wrapper, or why it is none of them.
 * BOLT11 requests are decoded by the node.
 */
export async function readLiquidPaymentInput(
  text: string,
  { decode, invoicePrefix, nativeRawAssetId, parseAddress }: ReadLiquidPaymentInputDependencies,
): Promise<PaymentInput> {
  const value = normalise(text)

  if (BOLT12.test(value)) return { kind: 'unsupported', what: 'bolt12' }
  if (value.startsWith('lnurl')) return { kind: 'unsupported', what: 'lnurl' }

  if (value.startsWith('ln')) {
    if (!value.startsWith(invoicePrefix)) {
      return BOLT11_SHAPE.test(value)
        ? { kind: 'wrong-network' }
        : { kind: 'invalid', reason: 'unrecognized' }
    }

    const decoded = await decodeOrInvalid(decode, value)

    if (!decoded) return { kind: 'invalid', reason: 'bad-invoice' }

    return {
      amount: decoded.amount,
      description: decoded.description,
      expiresAt: decoded.expiresAt,
      kind: 'bolt11',
      payee: decoded.payee,
      paymentHash: decoded.paymentHash,
      request: value,
    }
  }

  const address = await parseAddress(value)

  if (address.status === 'valid') return { address: address.address, kind: 'address' }
  if (address.status === 'wrong-network') return { kind: 'wrong-network' }
  // A Lightning address (`name@host`) resolves through LNURL.
  if (LIGHTNING_ADDRESS.test(value)) return { kind: 'unsupported', what: 'lnurl' }

  const wrapped = readWrappedAssetInvoice(value)

  if (!wrapped) return { kind: 'invalid', reason: 'unrecognized' }
  if ('invalid' in wrapped) return { kind: 'invalid', reason: wrapped.invalid }

  const { invoice } = wrapped
  const bolt11 = invoice.bolt11.toLowerCase()

  if (!bolt11.startsWith(invoicePrefix)) {
    return BOLT11_SHAPE.test(bolt11)
      ? { kind: 'wrong-network' }
      : { kind: 'invalid', reason: 'bad-invoice' }
  }

  const decoded = await decodeOrInvalid(decode, bolt11)

  if (!decoded) return { kind: 'invalid', reason: 'bad-invoice' }
  if (decoded.paymentHash.toLowerCase() !== invoice.paymentHash) {
    return { kind: 'invalid', reason: 'hash-mismatch' }
  }

  const isNative = invoice.asset === WRAPPED_NATIVE_ASSET

  if (isNative && decoded.amount !== invoice.amountMsat) {
    return { kind: 'invalid', reason: 'amount-mismatch' }
  }

  // An issued asset moves in whole base units.
  if (!isNative && !isWholeBaseUnits(invoice.amountMsat)) {
    return { kind: 'invalid', reason: 'not-whole-units' }
  }

  return {
    amount: invoice.amountMsat,
    bolt11,
    kind: 'asset-invoice',
    paymentHash: invoice.paymentHash,
    rawAssetId: isNative ? nativeRawAssetId : invoice.asset,
    wrapped: value,
  }
}
