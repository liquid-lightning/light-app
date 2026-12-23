import type { Holding } from '@repo/wallet-core'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'

/**
 * Whether the holding takes part in Lightning on its network: the node holds it, or is still
 * reading or failed to read what it holds (a node coming up has read nothing yet).
 */
export function hasLightningPart(holding: Holding) {
  return (
    positionOf(holding, 'lightning') !== undefined ||
    holding.pending.includes('lightning') ||
    holding.failed.includes('lightning')
  )
}

/** A holding's total in the three places it can be, in base units. */
type HoldingSplit = {
  wallet: string
  /** On the node, on chain: what is free there, its reserve, and what is on its way in or out. */
  node: string
  /** In channels, their reserves included. */
  lightning: string
}

/** The holding's split; null while the node's part is not read. */
export function splitOf(holding: Holding): HoldingSplit | null {
  const lightning = positionOf(holding, 'lightning')
  if (!lightning) return null

  const { moving, onNode } = lightning.amounts
  const node = (BigInt(moving) + BigInt(onNode)) / 1000n

  return {
    wallet: positionOf(holding, 'onchain')?.amount ?? '0',
    node: node.toString(),
    lightning: (BigInt(lightning.amount) - node).toString(),
  }
}

/** Base units as a share of a total, 0 to 1; an empty total has none. */
export function shareOf(amount: string, total: string) {
  const whole = BigInt(total)

  return whole === 0n ? 0 : Number((BigInt(amount) * 10_000n) / whole) / 10_000
}
