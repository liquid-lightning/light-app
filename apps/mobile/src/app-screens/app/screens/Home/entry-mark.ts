import {
  type ActivityEntry,
  type AssetId,
  LIGHTNING_LABEL_ORIGIN,
  type LightningNodeActivity,
} from '@repo/wallet-core'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  type LucideIcon,
  ZapIcon,
} from 'lucide-react-native'
import { Easing, ReduceMotion, SharedTransition } from 'react-native-reanimated'

/** Pairs a transaction's mark in an activity row with the large one heading its page. */
export const entryTransitionTag = (txid: string) => `tx-${txid}`

/**
 * How a row's mark grows into the transaction page's head and shrinks back: a transition uses
 * the builder of the view it starts from, so both marks get this one. The small icon crosses
 * over into the large pressed circle. Off with Reduce Motion: the marks then show in place.
 */
export const ENTRY_TRANSITION = SharedTransition.duration(400)
  .easing(Easing.out(Easing.cubic))
  .fadeContent({ fadeOut: { end: 0.5 }, fadeIn: { duration: 200 } })
  .reduceMotion(ReduceMotion.System)

/** Whether a wallet transaction moved money between the wallet and its Lightning node. */
export function isLightningMove(entry: ActivityEntry, node: LightningNodeActivity | null) {
  return node !== null || entry.label?.origin === LIGHTNING_LABEL_ORIGIN
}

/** Whether a transaction both took and added assets: a swap. */
export function isSwap(entry: ActivityEntry) {
  return (
    entry.changes.some(change => change.amount.startsWith('-')) &&
    entry.changes.some(change => !change.amount.startsWith('-'))
  )
}

/**
 * The mark of a wallet transaction seen from one asset: a move to or from Lightning, a swap,
 * or which way the asset went.
 */
export function entryIconOf(
  entry: ActivityEntry,
  node: LightningNodeActivity | null,
  assetId: AssetId,
): LucideIcon {
  if (isLightningMove(entry, node)) return ZapIcon
  if (isSwap(entry)) return ArrowLeftRightIcon

  const amount = entry.changes.find(change => change.assetId === assetId)?.amount ?? '0'

  return amount.startsWith('-') ? ArrowUpRightIcon : ArrowDownLeftIcon
}
