import { FEE_SPEEDS, type FeeSpeedBlocks, type SpeedRate } from '../../../wallet/feeSpeeds'

/**
 * Each fee speed on Bitcoin, in blocks to confirmation: the next block, about an hour, about a
 * day (Bitcoin Core's conventional `estimatesmartfee` targets).
 */
export const BITCOIN_FEE_SPEED_BLOCKS = {
  slow: 144,
  normal: 6,
  fast: 1,
} as const satisfies FeeSpeedBlocks

/**
 * The rate every speed gets when the server has no estimate at all (an idle signet or regtest):
 * 1 sat/vB, the relay floor of most nodes.
 */
export const BITCOIN_IDLE_FEE_RATE_SAT_PER_KVB = 1_000

/**
 * The rate each speed is offered at, slowest first, from an Esplora `fee-estimates` answer
 * (target in blocks → sat/kvB). A target the server does not list takes the estimate of the
 * nearest faster target it lists, so the speed still confirms in time; without one, its nearest
 * slower target's. A slower speed never costs more than a faster one: a rate that confirms
 * sooner confirms later too.
 */
export function bitcoinSpeedRates(estimates: ReadonlyMap<number, bigint>): SpeedRate[] {
  // Slowest first: the first listed target within a speed's is the nearest faster one.
  const targets = [...estimates.keys()].sort((left, right) => right - left)
  const rates = FEE_SPEEDS.map(speed => {
    const targetBlocks = BITCOIN_FEE_SPEED_BLOCKS[speed]
    const listed = targets.find(target => target <= targetBlocks) ?? targets.at(-1)

    return {
      feeRateSatPerKvb:
        listed === undefined ? BITCOIN_IDLE_FEE_RATE_SAT_PER_KVB : Number(estimates.get(listed)),
      speed,
      targetBlocks,
    }
  })

  // From the fastest down: each speed costs at most what the next faster one does.
  for (let at = rates.length - 2; at >= 0; at -= 1) {
    rates[at]!.feeRateSatPerKvb = Math.min(
      rates[at]!.feeRateSatPerKvb,
      rates[at + 1]!.feeRateSatPerKvb,
    )
  }

  return rates
}
