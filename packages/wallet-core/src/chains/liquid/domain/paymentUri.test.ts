import { describe, expect, test } from 'bun:test'

import { readLiquidPaymentUri } from './paymentUri'

const ADDRESS = 'tlq1qqexampleaddress'
const ASSET = 'AB'.repeat(32)

describe('a Liquid payment request', () => {
  test('is a bare address as is, trimmed', () => {
    expect(readLiquidPaymentUri(`  ${ADDRESS}\n`)).toEqual({ address: ADDRESS })
  })

  test('reads its amount, asset, label, message and Lightning fallback from the URI', () => {
    expect(
      readLiquidPaymentUri(
        `LiquidNetwork:${ADDRESS}?amount=0.0001&assetid=${ASSET}&label=Shop&message=Order%2042&lightning=lnbc1x`,
      ),
    ).toEqual({
      address: ADDRESS,
      amount: '0.0001',
      label: 'Shop',
      lightning: 'lnbc1x',
      message: 'Order 42',
      rawAssetId: ASSET.toLowerCase(),
    })
    expect(readLiquidPaymentUri(`liquidtestnet:${ADDRESS}`)).toEqual({ address: ADDRESS })
  })

  test('with an amount but no asset is refused: its units are unknown', () => {
    expect(readLiquidPaymentUri(`liquidnetwork:${ADDRESS}?amount=1`)).toBeNull()
  })

  test('with a malformed asset id, or a required parameter the wallet does not know, is refused', () => {
    expect(readLiquidPaymentUri(`liquidnetwork:${ADDRESS}?assetid=lbtc`)).toBeNull()
    expect(readLiquidPaymentUri(`liquidnetwork:${ADDRESS}?req-expiry=10`)).toBeNull()
  })

  test('naming its amount twice is refused: which one to pay is unknown', () => {
    expect(
      readLiquidPaymentUri(`liquidnetwork:${ADDRESS}?amount=1&amount=2&assetid=${ASSET}`),
    ).toBeNull()
  })
})
