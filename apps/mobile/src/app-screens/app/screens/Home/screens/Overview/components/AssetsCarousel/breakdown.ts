import { HOLDING_SOURCES, type Holding } from '@repo/wallet-core'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'

// Every source but the wallet's own: money a holding has in one of them is worth
// a breakdown of where it is.
const OTHER_SOURCES = HOLDING_SOURCES.filter(source => source !== 'onchain')

/** Whether a slide shows where the holding's money is: another source holds it, reads it or failed to. */
export function showsBreakdown(holding: Holding) {
  return OTHER_SOURCES.some(
    source =>
      holding.pending.includes(source) ||
      holding.failed.includes(source) ||
      positionOf(holding, source) !== undefined,
  )
}
