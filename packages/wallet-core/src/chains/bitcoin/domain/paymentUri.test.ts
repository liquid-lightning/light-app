import { describe, expect, test } from 'bun:test'

import { readBitcoinPaymentUri } from './paymentUri'

// BIP-321's own examples (its addresses are deliberately invalid: the parser reads, the wallet
// checks the address against the chain's network).
const ADDRESS = '175tWpb8K1S7NmH4Zx6rewF9WQrcZv245W'

describe('a Bitcoin payment request', () => {
  test('is a bare address as is, trimmed', () => {
    expect(readBitcoinPaymentUri(`  ${ADDRESS}\n`)).toEqual({ addresses: [ADDRESS] })
  })

  test.each([
    [`bitcoin:${ADDRESS}`, { addresses: [ADDRESS] }],
    [`bitcoin:${ADDRESS}?label=Luke-Jr`, { addresses: [ADDRESS], label: 'Luke-Jr' }],
    [
      `bitcoin:${ADDRESS}?amount=20.3&label=Luke-Jr`,
      { addresses: [ADDRESS], amount: '2030000000', label: 'Luke-Jr' },
    ],
    [
      `bitcoin:${ADDRESS}?amount=50&label=Luke-Jr&message=Donation%20for%20project%20xyz`,
      {
        addresses: [ADDRESS],
        amount: '5000000000',
        label: 'Luke-Jr',
        message: 'Donation for project xyz',
      },
    ],
    [
      `bitcoin:${ADDRESS}?lightning=lnbc420bogusinvoice`,
      { addresses: [ADDRESS], lightning: 'lnbc420bogusinvoice' },
    ],
    [`bitcoin:${ADDRESS}?sp=sp1qsilentpayment`, { addresses: [ADDRESS] }],
    [
      `bitcoin:${ADDRESS}?somethingyoudontunderstand=50&somethingelseyoudontget=999`,
      { addresses: [ADDRESS] },
    ],
    [
      'bitcoin:?bc=bc1qufgy354j3kmvuch987xe4s40836x3h0lg8f5nq&bc=bc1p5swkugezn97763tl0yty6556856uug0q6jflljvep9m4p7339x5qzyrh4q',
      {
        addresses: [
          'bc1qufgy354j3kmvuch987xe4s40836x3h0lg8f5nq',
          'bc1p5swkugezn97763tl0yty6556856uug0q6jflljvep9m4p7339x5qzyrh4q',
        ],
      },
    ],
    [
      'BITCOIN:BC1QUFGY354J3KMVUCH987XE4S40836X3H0LG8F5NQ?BC=BC1P5SWKUGEZN97763TL0YTY6556856UUG0Q6JFLLJVEP9M4P7339X5QZYRH4Q',
      {
        addresses: [
          'BC1QUFGY354J3KMVUCH987XE4S40836X3H0LG8F5NQ',
          'BC1P5SWKUGEZN97763TL0YTY6556856UUG0Q6JFLLJVEP9M4P7339X5QZYRH4Q',
        ],
      },
    ],
    [
      'bitcoin:?tb=tb1qghfhmd4zh7ncpmxl3qzhmq566jk8ckq4gafnmq',
      { addresses: ['tb1qghfhmd4zh7ncpmxl3qzhmq566jk8ckq4gafnmq'] },
    ],
  ])('reads BIP-321 example %s', (uri, expected) => {
    expect(readBitcoinPaymentUri(uri)).toEqual(expected)
  })

  test.each([
    // BIP-321 "Invalid URIs".
    `bitcoin:${ADDRESS}?label=Luke-Jr&label=Matt`,
    `bitcoin:${ADDRESS}?amount=42&amount=10`,
    `bitcoin:${ADDRESS}?amount=42&amount=42`,
    `bitcoin:${ADDRESS}?pop=callback%3a&req-pop=callback%3a`,
    'bitcoin:?bc=tb1qghfhmd4zh7ncpmxl3qzhmq566jk8ckq4gafnmq',
    // Required parameters this wallet does not implement.
    `bitcoin:${ADDRESS}?req-somethingyoudontunderstand=50&req-somethingelseyoudontget=999`,
    `bitcoin:${ADDRESS}?req-pop=https%3aevilwebsite.com`,
    // No on-chain address this wallet could pay.
    'bitcoin:?lightning=lnbc420bogusinvoice',
    'bitcoin:?lno=lno1bogusoffer&sp=sp1qsilentpayment',
    // Amounts that are not decimal BTC.
    `bitcoin:${ADDRESS}?amount=50,000.00`,
    `bitcoin:${ADDRESS}?amount=0.000000001`,
    // Malformed percent-encoding.
    `bitcoin:${ADDRESS}?message=%E0%A4%A`,
  ])('refuses %s', uri => {
    expect(readBitcoinPaymentUri(uri)).toBeNull()
  })

  test('reads keys case-insensitively and keeps a plus as a plus', () => {
    expect(readBitcoinPaymentUri(`bitcoin:${ADDRESS}?AMOUNT=1&Label=a+b`)).toEqual({
      addresses: [ADDRESS],
      amount: '100000000',
      label: 'a+b',
    })
  })
})
