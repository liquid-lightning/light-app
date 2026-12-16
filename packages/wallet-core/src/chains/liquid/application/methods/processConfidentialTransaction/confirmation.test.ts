import { describe, expect, test } from 'bun:test'

import { computed, fromDapp, type ShownConfirmation, verified } from '@repo/tx-manifest'

import {
  isProcessCtConfirmationData,
  PROCESS_CT_CONFIRMATION_KIND,
  type ProcessCtConfirmationData,
} from './confirmation'

const LBTC = '144c654344aa716d6f3abcc1ca90e5641e4e2a7f633bc09fe3baf64585819a49'
const RECEIPT = '3f9a8d6c2b1e4f7a9c0d5e3b8a6f1c2d4e7b9a0c3d5f8e1b2a4c6d9f0e3c21e'
const FACTORY = '5b7e2c9a4d1f8e3b6a0c7d2e9f4b1a8c5d3e7f0a2b9c6d4e1f8a3b5c7d0e9d913'
const FACTORY_ADDRESS = 'tex1pz4hq7m3y2kxd5r9w8c6n0f4s2a7j3l1g5v9b8t6e4d2q0p8m3d'
const PAYEE_ADDRESS = 'tex1qnz7rx5dk3y6m8qf2c4v9w0p7l5j3h8g6t4s2xa'
const CONTRACT_ADDRESS = 'tex1pq9w3e5r7t9y1u3i5o7p9a2s4d6f8g0h2j4k6l8z0x2c4v6b7xk2'
const TOKEN = 'aa'.repeat(32)

const MODEL: ShownConfirmation = {
  account: computed('Account 0'),
  action: fromDapp('create_offer'),
  blindedAmounts: [{ decidedBy: computed('output'), id: fromDapp('lender_payout') }],
  feeAsset: computed(LBTC),
  feeSats: computed('52'),
  inputs: [
    {
      address: verified(FACTORY_ADDRESS),
      asset: computed(FACTORY),
      kind: 'program',
      name: verified('issuance_factory'),
      sats: computed('1'),
    },
    { asset: computed(LBTC), kind: 'wallet', sats: computed('1000000') },
    { asset: computed(LBTC), kind: 'wallet', sats: computed('734619') },
  ],
  issuances: [
    {
      asset: computed(RECEIPT),
      index: 1,
      kind: 'new',
      sats: computed('1'),
      token: computed('7c'.repeat(32)),
      tokenSats: computed('0'),
    },
  ],
  netEffect: [
    { asset: computed(LBTC), sats: computed('-500052') },
    { asset: computed(RECEIPT), sats: computed('1') },
  ],
  outputs: [
    {
      address: computed(CONTRACT_ADDRESS),
      asset: computed(LBTC),
      kind: 'program',
      label: fromDapp('Collateral held until repayment'),
      name: computed('lending_contract'),
      sats: computed('500000'),
    },
    {
      address: verified(FACTORY_ADDRESS),
      asset: computed(FACTORY),
      kind: 'program',
      name: computed('issuance_factory'),
      sats: computed('1'),
    },
    { asset: computed(RECEIPT), kind: 'wallet', sats: computed('1') },
    {
      address: fromDapp(PAYEE_ADDRESS),
      asset: computed(LBTC),
      kind: 'address',
      name: fromDapp('lender_payout'),
      sats: computed('1000'),
    },
    {
      asset: computed(LBTC),
      dataBytes: 50,
      kind: 'data',
      name: fromDapp('offer_record'),
      sats: computed('0'),
    },
    { asset: computed(LBTC), kind: 'change', sats: computed('1234567') },
  ],
  programs: [
    {
      address: verified(FACTORY_ADDRESS),
      cmr: computed('cc'.repeat(32)),
      tapleafHash: computed('1e'.repeat(32)),
      utxoType: fromDapp('issuance_factory'),
      verified: computed(true),
    },
    {
      address: computed(CONTRACT_ADDRESS),
      cmr: computed('dd'.repeat(32)),
      tapleafHash: computed('2f'.repeat(32)),
      utxoType: fromDapp('lending_contract'),
      verified: computed(false),
    },
  ],
  protocol: fromDapp('lending'),
  publishedAmounts: [{ id: computed('change'), reason: computed('spendable-change') }],
  summary: fromDapp([
    { text: 'Lend out 100 USDt against 0.005 ' },
    { asset: LBTC },
    { text: ' of collateral.' },
  ]),
}

const OFFER: ProcessCtConfirmationData = {
  assets: { [LBTC]: { decimals: 8, ticker: 'L-BTC' } },
  broadcast: true,
  kind: PROCESS_CT_CONFIRMATION_KIND,
  network: 'Liquid Testnet',
  speeds: [{ feeRateSatPerKvb: 100, shown: MODEL, speed: 'fast', targetBlocks: 1 }],
}

const payload = (shown: unknown = MODEL, extra: Record<string, unknown> = {}) => ({
  ...OFFER,
  speeds: [{ feeRateSatPerKvb: 100, shown, speed: 'fast', targetBlocks: 1 }],
  ...extra,
})

const spoiled = (field: keyof ShownConfirmation, value: unknown) => ({ ...MODEL, [field]: value })

describe('the payload this surface accepts', () => {
  test('recognises the one the method builds', () => {
    expect(isProcessCtConfirmationData(payload())).toBe(true)
  })

  test('accepts a model carrying no summary, which is a protocol that wrote none', () => {
    const { summary: _summary, ...withoutSummary } = MODEL

    expect(isProcessCtConfirmationData(payload(withoutSummary))).toBe(true)
  })

  test('refuses a payload of another kind, or of no shape at all', () => {
    expect(isProcessCtConfirmationData({ kind: 'liquid.signPset' })).toBe(false)
    expect(isProcessCtConfirmationData(null)).toBe(false)
    expect(isProcessCtConfirmationData(undefined)).toBe(false)
    expect(isProcessCtConfirmationData('a string')).toBe(false)
  })

  test('refuses its own kind backed by nothing, or by something that is not a model', () => {
    expect(isProcessCtConfirmationData({ kind: PROCESS_CT_CONFIRMATION_KIND })).toBe(false)
    expect(isProcessCtConfirmationData(payload(null))).toBe(false)
    expect(isProcessCtConfirmationData(payload('not a model'))).toBe(false)
    expect(isProcessCtConfirmationData(payload({}))).toBe(false)
  })

  test('refuses a payload with no speed to offer, or a speed without its block target', () => {
    expect(isProcessCtConfirmationData(payload(MODEL, { speeds: [] }))).toBe(false)
    expect(isProcessCtConfirmationData(payload(MODEL, { speeds: [{ shown: MODEL }] }))).toBe(false)
  })

  test('refuses a payload without the network or the assets it names', () => {
    expect(isProcessCtConfirmationData(payload(MODEL, { network: undefined }))).toBe(false)
    expect(isProcessCtConfirmationData(payload(MODEL, { assets: undefined }))).toBe(false)
    expect(
      isProcessCtConfirmationData(payload(MODEL, { assets: { [TOKEN]: { ticker: 'T' } } })),
    ).toBe(false)
  })

  test('refuses a value that lost its origin on the way here', () => {
    expect(isProcessCtConfirmationData(payload(spoiled('account', 'Account 0')))).toBe(false)
    expect(isProcessCtConfirmationData(payload(spoiled('protocol', { value: 'lending' })))).toBe(
      false,
    )
  })

  test('refuses an origin this wallet has no word for', () => {
    expect(
      isProcessCtConfirmationData(payload(spoiled('action', { origin: 'trusted', value: 'Pay' }))),
    ).toBe(false)
  })

  test('refuses an amount that is not a whole number of base units', () => {
    expect(isProcessCtConfirmationData(payload(spoiled('feeSats', computed('0.5'))))).toBe(false)
    expect(isProcessCtConfirmationData(payload(spoiled('feeSats', computed(''))))).toBe(false)
    expect(isProcessCtConfirmationData(payload(spoiled('feeSats', computed(344))))).toBe(false)
  })

  test('refuses a fee with a sign on it, and keeps the sign on a balance change', () => {
    expect(isProcessCtConfirmationData(payload(spoiled('feeSats', computed('-344'))))).toBe(false)
    expect(
      isProcessCtConfirmationData(
        payload(spoiled('netEffect', [{ asset: computed(TOKEN), sats: computed('-50500') }])),
      ),
    ).toBe(true)
  })

  test('refuses a list that is not one, or a row missing half of itself', () => {
    expect(isProcessCtConfirmationData(payload(spoiled('netEffect', {})))).toBe(false)
    expect(
      isProcessCtConfirmationData(payload(spoiled('netEffect', [{ asset: computed(TOKEN) }]))),
    ).toBe(false)
    expect(
      isProcessCtConfirmationData(payload(spoiled('blindedAmounts', [{ id: fromDapp('out') }]))),
    ).toBe(false)
  })

  test('refuses a blinding reason outside the closed set the app words', () => {
    expect(
      isProcessCtConfirmationData(
        payload(
          spoiled('blindedAmounts', [
            { decidedBy: computed('this protocol asks for it to be blinded'), id: fromDapp('out') },
          ]),
        ),
      ),
    ).toBe(false)
    expect(
      isProcessCtConfirmationData(
        payload(
          spoiled('publishedAmounts', [{ id: computed('change'), reason: computed('because') }]),
        ),
      ),
    ).toBe(false)
  })

  test('refuses an input or output of a kind it has no word for, or with a signed amount', () => {
    const row = { asset: computed(TOKEN), kind: 'wallet', sats: computed('1') }

    expect(isProcessCtConfirmationData(payload(spoiled('inputs', [row])))).toBe(true)
    expect(isProcessCtConfirmationData(payload(spoiled('inputs', [{ ...row, kind: 'fee' }])))).toBe(
      false,
    )
    expect(
      isProcessCtConfirmationData(payload(spoiled('outputs', [{ ...row, sats: computed('-1') }]))),
    ).toBe(false)
    expect(
      isProcessCtConfirmationData(payload(spoiled('outputs', [{ ...row, name: 'unattributed' }]))),
    ).toBe(false)
  })

  test('refuses a program row that does not carry its type or its verdict', () => {
    expect(
      isProcessCtConfirmationData(
        payload(spoiled('programs', [{ address: verified('tex1p'), verified: computed(true) }])),
      ),
    ).toBe(false)
    expect(
      isProcessCtConfirmationData(
        payload(
          spoiled('programs', [
            { address: verified('tex1p'), utxoType: fromDapp('p2pk'), verified: computed('yes') },
          ]),
        ),
      ),
    ).toBe(false)
  })

  test('refuses a summary that is present and unattributed', () => {
    expect(isProcessCtConfirmationData(payload(spoiled('summary', 'the dapp says so')))).toBe(false)
  })

  test('refuses a summary whose asset is not an asset id', () => {
    expect(
      isProcessCtConfirmationData(payload(spoiled('summary', fromDapp([{ asset: 'L-BTC' }])))),
    ).toBe(false)
  })

  test("refuses a leg label that is not the dapp's text", () => {
    const outputs = MODEL.outputs.map(row => ({ ...row, label: 'Collateral' }))

    expect(isProcessCtConfirmationData(payload(spoiled('outputs', outputs)))).toBe(false)
  })
})
