import { describe, expect, test } from 'bun:test'

import type { ParseAddressResult } from '../../../accounts/types'
import type {
  DecodedBolt11,
  DecodedBolt12,
  PaymentInputInvalidReason,
} from '../../../lightning/contract'
import { LightningError } from '../../../lightning/errors'
import { readLiquidPaymentInput, type ReadLiquidPaymentInputDependencies } from './paymentInput'

const NATIVE = '5ac9f65c0efcc4775e0baec4ec03abdde22473cd3cf33c0419ca290e0751b225'
const TOKEN = 'cd'.repeat(32)
const HASH = 'ab'.repeat(32)
const BOLT11 = 'lnert10u1pexamplebolt11data'
const ADDRESS = 'el1qqexampleaddress'
const OFFER = 'lno1qexampleoffer'
const DECODED_OFFER: DecodedBolt12 = {
  amount: null,
  description: 'tips',
  issuer: 'shop',
  kind: 'bolt12',
  what: 'offer',
}

/** A node that decodes `BOLT11`, to `HASH` and 1,000,000 msat, and `OFFER`. */
function dependencies(decoded: Partial<DecodedBolt11> = {}): ReadLiquidPaymentInputDependencies & {
  decoded: string[]
} {
  const decodedRequests: string[] = []

  return {
    decode: async request => {
      decodedRequests.push(request)

      if (request === OFFER) return DECODED_OFFER
      if (request !== BOLT11) throw new LightningError('invalid-request', 'Not a BOLT11.')

      return {
        amount: '1000000',
        description: 'coffee',
        expiresAt: 9,
        kind: 'bolt11',
        payee: '02payee',
        paymentHash: HASH,
        ...decoded,
      }
    },
    decoded: decodedRequests,
    invoicePrefix: 'lnert',
    nativeRawAssetId: NATIVE,
    // Accepts the address alone or in a payment URI, as the wallet's address rules would.
    parseAddress: async (value): Promise<ParseAddressResult> =>
      value === ADDRESS || value.startsWith(`liquidnetwork:${ADDRESS}?`)
        ? { address: ADDRESS, isConfidential: true, status: 'valid' }
        : { status: 'invalid' },
  }
}

const wrap = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

const wrapper = (fields: Record<string, unknown> = {}) =>
  wrap({ amount_msat: 5000, asset: TOKEN, bolt11: BOLT11, payment_hash: HASH, v: 1, ...fields })

describe('a BOLT11 and its wrapped asset invoice read differently', () => {
  test('the bare BOLT11 is an L-BTC request decoded by the node', async () => {
    expect(await readLiquidPaymentInput(BOLT11, dependencies())).toEqual({
      amount: '1000000',
      description: 'coffee',
      expiresAt: 9,
      kind: 'bolt11',
      payee: '02payee',
      paymentHash: HASH,
      request: BOLT11,
    })
  })

  test('the wrapper is an asset invoice in its asset, for its exact amount', async () => {
    const wrapped = wrapper()

    expect(await readLiquidPaymentInput(wrapped, dependencies())).toEqual({
      amount: '5000',
      bolt11: BOLT11,
      kind: 'asset-invoice',
      paymentHash: HASH,
      rawAssetId: TOKEN,
      wrapped,
    })
  })

  test('a wrapper of the native asset names the chain asset and must match the BOLT11 amount', async () => {
    const native = wrapper({ amount_msat: 1000000, asset: 'lbtc' })

    expect(await readLiquidPaymentInput(native, dependencies())).toMatchObject({
      kind: 'asset-invoice',
      rawAssetId: NATIVE,
    })
    expect(
      await readLiquidPaymentInput(wrapper({ amount_msat: 999, asset: 'lbtc' }), dependencies()),
    ).toEqual({
      kind: 'invalid',
      reason: 'amount-mismatch',
    })
  })

  test('an amount past 2^53 keeps every digit; one past u64 is invalid', async () => {
    const wrapAmount = (amount: string) =>
      Buffer.from(
        `{"v":1,"bolt11":"${BOLT11}","payment_hash":"${HASH}","asset":"${TOKEN}","amount_msat":${amount}}`,
      ).toString('base64url')

    expect(
      await readLiquidPaymentInput(wrapAmount('12345678901234567000'), dependencies()),
    ).toMatchObject({
      amount: '12345678901234567000',
    })
    expect(
      await readLiquidPaymentInput(wrapAmount('18446744073709552000'), dependencies()),
    ).toEqual({
      kind: 'invalid',
      reason: 'bad-fields',
    })
  })
})

describe('a wrapper that does not hold together is invalid, with the reason', () => {
  const cases: [string, string, PaymentInputInvalidReason][] = [
    ['JSON that does not parse', Buffer.from('{"v":1,').toString('base64url'), 'bad-json'],
    ['another version', wrapper({ v: 2 }), 'bad-version'],
    ['a malformed hash', wrapper({ payment_hash: 'xyz' }), 'bad-fields'],
    ['a zero amount', wrapper({ amount_msat: 0 }), 'bad-fields'],
    ['a BOLT11 the node cannot decode', wrapper({ bolt11: 'lnert1garbage' }), 'bad-invoice'],
    [
      'a hash the BOLT11 does not commit to',
      wrapper({ payment_hash: 'cd'.repeat(32) }),
      'hash-mismatch',
    ],
    ['an issued amount finer than one unit', wrapper({ amount_msat: 5001 }), 'not-whole-units'],
  ]

  for (const [name, text, reason] of cases) {
    test(name, async () => {
      expect(await readLiquidPaymentInput(text, dependencies())).toEqual({
        kind: 'invalid',
        reason,
      })
    })
  }

  test('a wrapper around another network’s BOLT11 is wrong-network', async () => {
    expect(
      await readLiquidPaymentInput(wrapper({ bolt11: 'lnbc10u1pexampledata' }), dependencies()),
    ).toEqual({
      kind: 'wrong-network',
    })
  })
})

describe('the Send field', () => {
  test('normalises URIs, spaces and QR uppercase before reading', async () => {
    const deps = dependencies()

    expect(await readLiquidPaymentInput(` LIGHTNING:${BOLT11.toUpperCase()} `, deps)).toMatchObject(
      { kind: 'bolt11' },
    )
    expect(
      await readLiquidPaymentInput(`liquidnetwork:${ADDRESS}?amount=1&LIGHTNING=${BOLT11}`, deps),
    ).toMatchObject({
      kind: 'bolt11',
    })
    expect(deps.decoded).toEqual([BOLT11, BOLT11])
  })

  test('tells addresses, other networks and unsupported requests apart', async () => {
    const deps = dependencies()

    expect(await readLiquidPaymentInput(ADDRESS, deps)).toEqual({
      address: ADDRESS,
      kind: 'address',
    })
    expect(await readLiquidPaymentInput('lnbc10u1pexampledata', deps)).toEqual({
      kind: 'wrong-network',
    })
    expect(await readLiquidPaymentInput('lntex10u1pexampledata', deps)).toEqual({
      kind: 'wrong-network',
    })
    expect(await readLiquidPaymentInput('lnr1qexamplerequest', deps)).toEqual({
      kind: 'unsupported',
      what: 'invoice-request',
    })
    // An `@` in a URI parameter does not make an address a Lightning address.
    expect(
      await readLiquidPaymentInput(`liquidnetwork:${ADDRESS}?message=pay@example.com`, deps),
    ).toEqual({ address: ADDRESS, kind: 'address' })
    expect(await readLiquidPaymentInput('LNURL1DP68GURN', deps)).toEqual({
      kind: 'unsupported',
      what: 'lnurl',
    })
    expect(await readLiquidPaymentInput('satoshi@example.com', deps)).toEqual({
      kind: 'unsupported',
      what: 'lnurl',
    })
    expect(await readLiquidPaymentInput('not a thing', deps)).toEqual({
      kind: 'invalid',
      reason: 'unrecognized',
    })
    expect(deps.decoded).toEqual([])
  })

  test('a BOLT12 offer, scanned uppercase, is decoded by the node with its description and issuer', async () => {
    const deps = dependencies()

    expect(await readLiquidPaymentInput(`lightning:${OFFER.toUpperCase()}`, deps)).toEqual({
      amount: null,
      description: 'tips',
      issuer: 'shop',
      kind: 'bolt12',
      request: OFFER,
      what: 'offer',
    })
    // A BOLT12 string the node cannot read, or reads as a BOLT11, is no payable request.
    expect(await readLiquidPaymentInput('lni1qgarbage', deps)).toEqual({
      kind: 'invalid',
      reason: 'bad-invoice',
    })
    expect(deps.decoded).toEqual([OFFER, 'lni1qgarbage'])
  })
})
