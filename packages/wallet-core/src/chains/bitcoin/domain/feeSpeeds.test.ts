import { describe, expect, test } from 'bun:test'

import { BITCOIN_IDLE_FEE_RATE_SAT_PER_KVB, bitcoinSpeedRates } from './feeSpeeds'

/** An Esplora `fee-estimates` answer as the native client gives it: blocks → sat/kvB. */
const estimates = (entries: [number, number][]) =>
  new Map(entries.map(([target, rate]) => [target, BigInt(rate)]))

describe('the Bitcoin fee speeds', () => {
  test('take the estimates of their targets: a day, an hour, the next block', () => {
    expect(
      bitcoinSpeedRates(
        estimates([
          [1, 20_000],
          [2, 15_000],
          [6, 8_000],
          [144, 1_200],
          [1008, 1_000],
        ]),
      ),
    ).toEqual([
      { feeRateSatPerKvb: 1_200, speed: 'slow', targetBlocks: 144 },
      { feeRateSatPerKvb: 8_000, speed: 'normal', targetBlocks: 6 },
      { feeRateSatPerKvb: 20_000, speed: 'fast', targetBlocks: 1 },
    ])
  })

  test('take the nearest faster target the server lists, else its nearest slower one', () => {
    expect(
      bitcoinSpeedRates(
        estimates([
          [2, 15_000],
          [5, 9_000],
          [25, 3_000],
        ]),
      ),
    ).toEqual([
      { feeRateSatPerKvb: 3_000, speed: 'slow', targetBlocks: 144 },
      { feeRateSatPerKvb: 9_000, speed: 'normal', targetBlocks: 6 },
      { feeRateSatPerKvb: 15_000, speed: 'fast', targetBlocks: 1 },
    ])
  })

  test('never cost more for a slower speed than for a faster one', () => {
    // A signet answer: its node estimated the next block cheaper than the next 25.
    expect(
      bitcoinSpeedRates(
        estimates([
          [1, 100],
          [6, 100],
          [17, 13_518],
          [25, 13_518],
          [504, 100],
        ]),
      ),
    ).toEqual([
      { feeRateSatPerKvb: 100, speed: 'slow', targetBlocks: 144 },
      { feeRateSatPerKvb: 100, speed: 'normal', targetBlocks: 6 },
      { feeRateSatPerKvb: 100, speed: 'fast', targetBlocks: 1 },
    ])
  })

  test('go at the relay floor when the server has no estimate at all', () => {
    expect(bitcoinSpeedRates(new Map()).map(({ feeRateSatPerKvb }) => feeRateSatPerKvb)).toEqual([
      BITCOIN_IDLE_FEE_RATE_SAT_PER_KVB,
      BITCOIN_IDLE_FEE_RATE_SAT_PER_KVB,
      BITCOIN_IDLE_FEE_RATE_SAT_PER_KVB,
    ])
  })
})
