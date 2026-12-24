import {
  type ActivityEntry,
  type AssetId,
  LIGHTNING_LABEL_ORIGIN,
  type LightningNodeActivity,
  type LightningPaymentStatus,
} from '@repo/wallet-core'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  HourglassIcon,
  type LucideIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react-native'

import type { MarkFaceProps } from '@/common/MoneyHead'

/** An activity row's icon and, where another one heads the row's page, that one. */
type EntryMark = { row: LucideIcon; head: MarkFaceProps }

/** A Lightning payment's marks. */
export const PAYMENT_MARKS: Record<LightningPaymentStatus, EntryMark> = {
  pending: { row: HourglassIcon, head: { icon: ZapIcon, isPending: true } },
  complete: { row: ZapIcon, head: { icon: CheckIcon, tone: 'success' } },
  failed: { row: ZapIcon, head: { icon: XIcon, tone: 'danger' } },
}

/** A paid Lightning invoice's marks. */
export const PAID_INVOICE_MARK: EntryMark = {
  row: ZapIcon,
  head: { icon: CheckIcon, tone: 'success' },
}

// Each pairs the mark in an activity row with the large one heading its page.
export const entryTransitionTag = (txid: string) => `tx-${txid}`
export const paymentTransitionTag = (paymentHash: string) => `payment-${paymentHash}`
export const invoiceTransitionTag = (paymentHash: string) => `invoice-${paymentHash}`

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
