import { describe, expect, test } from 'bun:test'

import type { LightningAddressCheck } from './chainAdapter'
import type { DecodedBolt11, DecodedBolt12, PaymentInputInvalidReason } from './contract'
import { LightningError } from './errors'
import {
  looksLikeRequest,
  readPaymentInput,
  type ReadPaymentInputDependencies,
} from './paymentInput'
import { readWrappedAssetInvoice } from './providers/ember/wrappedAssetInvoice'

const CHAIN_ID = 'bip122:test'
/** The provider's id of the chain's native asset, and the wallet's. */
const PROVIDER_NATIVE = 'native'
const NATIVE = `${CHAIN_ID}/slip44:0`
const TOKEN = 'cd'.repeat(32)
const HASH = 'ab'.repeat(32)
const BOLT11 = 'lnbcrt10u1pexamplebolt11data'
const ADDRESS = 'bcrt1qexampleaddress'
const OFFER = 'lno1qexampleoffer'
const DECODED_OFFER: DecodedBolt12 = {
  amount: null,
  description: 'tips',
  issuer: 'shop',
  kind: 'bolt12',
  what: 'offer',
}

/** A node that decodes `BOLT11`, to `HASH` and 1,000,000 msat, and `OFFER`. */
function dependencies(decoded: Partial<DecodedBolt11> = {}): ReadPaymentInputDependencies & {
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
    ids: {
      native: NATIVE,
      providerNative: { id: PROVIDER_NATIVE, matches: id => id === PROVIDER_NATIVE },
      toProvider: assetId => assetId.slice(`${CHAIN_ID}/token:`.length),
      toWallet: providerAssetId => `${CHAIN_ID}/token:${providerAssetId}`,
    },
    invoicePrefix: 'lnbcrt',
    // Accepts the address alone or in a payment URI, as the wallet's address rules would.
    readAddress: async (value): Promise<LightningAddressCheck> =>
      value === ADDRESS || value.startsWith(`bitcoin:${ADDRESS}?`)
        ? { address: ADDRESS, status: 'valid' }
        : { status: 'invalid' },
    readAssetInvoice: text => readWrappedAssetInvoice(text, PROVIDER_NATIVE),
    uriSchemes: ['bitcoin'],
  }
}

const wrap = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

const wrapper = (fields: Record<string, unknown> = {}) =>
  wrap({ amount_msat: 5000, asset: TOKEN, bolt11: BOLT11, payment_hash: HASH, v: 1, ...fields })

describe('a request told by its look, without the node', () => {
  const invoice = 'lnbcrt10u1pqqqsyqcyq5rqwzqf'

  test('is a BOLT11 of the network, an offer or an asset invoice over one', () => {
    const given = dependencies()

    for (const text of [
      invoice,
      `lightning:${invoice.toUpperCase()}`,
      `bitcoin:${ADDRESS}?lightning=${invoice}`,
      OFFER,
      wrapper({ bolt11: invoice }),
    ]) {
      expect(looksLikeRequest(text, given)).toBe(true)
    }

    expect(given.decoded).toEqual([])
  })

  test("is not an address, another network's invoice or half of one", () => {
    for (const text of [ADDRESS, 'lnbc10u1pqqqsyqcyq5rqwzqf', 'lnbcrt', 'lnurl1dp68gurn', '']) {
      expect(looksLikeRequest(text, dependencies())).toBe(false)
    }
  })
})

describe('a BOLT11 and its wrapped asset invoice read differently', () => {
  test('the bare BOLT11 is a request in the native asset, decoded by the node', async () => {
    expect(await readPaymentInput(BOLT11, dependencies())).toEqual({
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

    expect(await readPaymentInput(wrapped, dependencies())).toEqual({
      amount: '5000',
      bolt11: BOLT11,
      kind: 'asset-invoice',
      assetId: `${CHAIN_ID}/token:${TOKEN}`,
      paymentHash: HASH,
      wrapped,
    })
  })

  test('a wrapper of the native asset names the chain asset and must match the BOLT11 amount', async () => {
    const native = wrapper({ amount_msat: 1000000, asset: PROVIDER_NATIVE })

    expect(await readPaymentInput(native, dependencies())).toMatchObject({
      assetId: NATIVE,
      kind: 'asset-invoice',
    })
    expect(
      await readPaymentInput(wrapper({ amount_msat: 999, asset: PROVIDER_NATIVE }), dependencies()),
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
      await readPaymentInput(wrapAmount('12345678901234567000'), dependencies()),
    ).toMatchObject({
      amount: '12345678901234567000',
    })
    expect(await readPaymentInput(wrapAmount('18446744073709552000'), dependencies())).toEqual({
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
    ['a BOLT11 the node cannot decode', wrapper({ bolt11: 'lnbcrt1garbage' }), 'bad-invoice'],
    [
      'a hash the BOLT11 does not commit to',
      wrapper({ payment_hash: 'cd'.repeat(32) }),
      'hash-mismatch',
    ],
    ['an issued amount finer than one unit', wrapper({ amount_msat: 5001 }), 'not-whole-units'],
  ]

  for (const [name, text, reason] of cases) {
    test(name, async () => {
      expect(await readPaymentInput(text, dependencies())).toEqual({
        kind: 'invalid',
        reason,
      })
    })
  }

  test('a wrapper around another network’s BOLT11 is wrong-network', async () => {
    expect(
      await readPaymentInput(wrapper({ bolt11: 'lnbc10u1pexampledata' }), dependencies()),
    ).toEqual({
      kind: 'wrong-network',
    })
  })
})

describe('the Send field', () => {
  test('normalises URIs, spaces and QR uppercase before reading', async () => {
    const deps = dependencies()

    expect(await readPaymentInput(` LIGHTNING:${BOLT11.toUpperCase()} `, deps)).toMatchObject({
      kind: 'bolt11',
    })
    expect(
      await readPaymentInput(`bitcoin:${ADDRESS}?amount=1&LIGHTNING=${BOLT11}`, deps),
    ).toMatchObject({
      kind: 'bolt11',
    })
    expect(deps.decoded).toEqual([BOLT11, BOLT11])
  })

  test('tells addresses, other networks and unsupported requests apart', async () => {
    const deps = dependencies()

    expect(await readPaymentInput(ADDRESS, deps)).toEqual({
      address: ADDRESS,
      kind: 'address',
    })
    expect(await readPaymentInput('lnbc10u1pexampledata', deps)).toEqual({
      kind: 'wrong-network',
    })
    expect(await readPaymentInput('lntb10u1pexampledata', deps)).toEqual({
      kind: 'wrong-network',
    })
    expect(await readPaymentInput('lnr1qexamplerequest', deps)).toEqual({
      kind: 'unsupported',
      what: 'invoice-request',
    })
    // An `@` in a URI parameter does not make an address a Lightning address.
    expect(await readPaymentInput(`bitcoin:${ADDRESS}?message=pay@example.com`, deps)).toEqual({
      address: ADDRESS,
      kind: 'address',
    })
    expect(await readPaymentInput('LNURL1DP68GURN', deps)).toEqual({
      kind: 'unsupported',
      what: 'lnurl',
    })
    expect(await readPaymentInput('satoshi@example.com', deps)).toEqual({
      kind: 'unsupported',
      what: 'lnurl',
    })
    expect(await readPaymentInput('not a thing', deps)).toEqual({
      kind: 'invalid',
      reason: 'unrecognized',
    })
    expect(deps.decoded).toEqual([])
  })

  test('a BOLT12 offer, scanned uppercase, is decoded by the node with its description and issuer', async () => {
    const deps = dependencies()

    expect(await readPaymentInput(`lightning:${OFFER.toUpperCase()}`, deps)).toEqual({
      amount: null,
      description: 'tips',
      issuer: 'shop',
      kind: 'bolt12',
      request: OFFER,
      what: 'offer',
    })
    // A BOLT12 string the node cannot read, or reads as a BOLT11, is no payable request.
    expect(await readPaymentInput('lni1qgarbage', deps)).toEqual({
      kind: 'invalid',
      reason: 'bad-invoice',
    })
    expect(deps.decoded).toEqual([OFFER, 'lni1qgarbage'])
  })
})
