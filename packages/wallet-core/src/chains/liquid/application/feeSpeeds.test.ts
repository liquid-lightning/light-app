import { describe, expect, test } from 'bun:test'

import {
  DEFAULT_FEE_RATE_SAT_PER_KVB,
  liquidFeeRateReader,
  quoteTransferSpeeds,
  readSpeedRates,
} from './feeSpeeds'

describe('the rate each speed is offered at', () => {
  test('is read per block target, slowest first', async () => {
    const rates = await readSpeedRates(async targetBlocks => 1000 / targetBlocks)

    expect(rates).toEqual([
      { feeRateSatPerKvb: 1000 / 60, speed: 'slow', targetBlocks: 60 },
      { feeRateSatPerKvb: 100, speed: 'normal', targetBlocks: 10 },
      { feeRateSatPerKvb: 1000, speed: 'fast', targetBlocks: 1 },
    ])
  })

  test("and falls back to the network's floor where the backend gives no estimate", async () => {
    const rates = await readSpeedRates(async () => {
      throw new Error('no estimates here')
    })

    expect(rates.every(rate => rate.feeRateSatPerKvb === DEFAULT_FEE_RATE_SAT_PER_KVB)).toBe(true)
  })

  test("is fetched from the chain's backend through the injected fetch", async () => {
    const asked: string[] = []
    const chain = { settings: { backend: { url: 'https://esplora.invalid/api/' } } } as never
    const http = {
      fetch: (async (input: string) => {
        asked.push(input)

        return Response.json({ '1': 0.25, '10': 0.1 })
      }) as unknown as typeof fetch,
    }

    const rates = await readSpeedRates(liquidFeeRateReader(chain, http))

    expect(asked.every(url => url === 'https://esplora.invalid/api/fee-estimates')).toBe(true)
    expect(rates.map(rate => rate.feeRateSatPerKvb)).toEqual([100, 100, 250])
  })
})

describe('a transfer quoted at every speed', () => {
  test('keeps each quote beside the block target it answers', async () => {
    const backend = {
      quoteTransfer: async (_account: unknown, _params: unknown, _asset: string, rate: number) => ({
        amount: '5000',
        feeRateSatPerKvb: rate,
        feeSats: String(rate / 10),
      }),
    } as never

    const quotes = await quoteTransferSpeeds(backend, {} as never, {} as never, 'asset', [
      { feeRateSatPerKvb: 100, speed: 'slow', targetBlocks: 60 },
      { feeRateSatPerKvb: 300, speed: 'fast', targetBlocks: 1 },
    ])

    expect(quotes.map(({ feeSats, targetBlocks }) => [targetBlocks, feeSats])).toEqual([
      [60, '10'],
      [1, '30'],
    ])
  })
})
