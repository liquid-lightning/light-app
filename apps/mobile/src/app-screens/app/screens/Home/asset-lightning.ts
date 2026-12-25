import type { Holding } from '@repo/wallet-core'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import {
  type HeldPlace,
  heldPlacesOf,
  scaleUnits,
  type Token,
} from '@/app-screens/app/screens/Home/tokens'

import type { LightningState } from './hooks/use-lightning-state'

// More than any token counts in.
const MAX_DECIMALS = 30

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

/**
 * A token's split over its networks, in its own base units; null while no node's part of it is
 * read. Where Lightning takes no part, or its part is not read, what the wallet has counts.
 */
export function tokenSplitOf(token: Token): HoldingSplit | null {
  const parts = heldPlacesOf(token).map(({ holding }) => ({ holding, split: splitOf(holding) }))

  if (parts.every(({ split }) => split === null)) return null

  const sumOf = (part: keyof HoldingSplit) =>
    parts
      .reduce((sum, { holding, split }) => {
        const amount = split?.[part] ?? (part === 'wallet' ? holding.total : '0')

        return sum + BigInt(scaleUnits(amount, holding.decimals, token.decimals))
      }, 0n)
      .toString()

  return { wallet: sumOf('wallet'), node: sumOf('node'), lightning: sumOf('lightning') }
}

/** What speaks for a token whose networks each have a Lightning state of their own. */
type PlaceState = { place: HeldPlace; state: LightningState }

const TONE_ORDER = ['danger', 'warning', 'accent', 'muted'] as const

/**
 * The network that speaks for the token's Lightning: of those that can pay now the one that can
 * pay the most, as a payment goes through one network; with none, the one that asks for the most
 * attention.
 */
export function leadingLightningOf<T extends PlaceState>(states: readonly T[]): T | undefined {
  const canSendOf = ({ place: { holding } }: T) =>
    // To one common precision, so that networks counting in other decimals compare.
    BigInt(positionOf(holding, 'lightning')?.amounts.canSend ?? '0') *
    10n ** BigInt(MAX_DECIMALS - holding.decimals)
  const live = states.filter(({ state }) => state.figures === 'live')

  if (live.length > 0) {
    return live.reduce((best, next) => (canSendOf(next) > canSendOf(best) ? next : best))
  }

  return TONE_ORDER.map(tone => states.find(({ state }) => state.tone === tone)).find(
    found => found !== undefined,
  )
}

/** Base units as a share of a total, 0 to 1; an empty total has none. */
export function shareOf(amount: string, total: string) {
  const whole = BigInt(total)

  return whole === 0n ? 0 : Number((BigInt(amount) * 10_000n) / whole) / 10_000
}
