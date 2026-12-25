import { z } from 'zod'

import type { ActivityEntry, ActivityPage } from '../wallet/types'
import type { LightningActivityItem, LightningNodeActivity } from './contract'

/**
 * One transaction is one item: a wallet transaction that is also the node's (a top-up, a
 * withdrawal, any send between them) is the wallet's entry with the node's side as `node`, never
 * a node item too.
 */
export type MergedActivityItem =
  | { source: 'wallet'; entry: ActivityEntry; node: LightningNodeActivity | null }
  | { source: 'lightning'; item: LightningActivityItem }

export type MergedActivityPage = {
  items: MergedActivityItem[]
  /** As the wallet's `ActivityPage`: until then its transactions are missing. */
  isScanned: boolean
  nextCursor: string | null
}

export type MergeActivityPageInput = {
  /** A previous page's `nextCursor`; null for the first page. */
  cursor: string | null
  /** The wallet's activity page at its own cursor. */
  loadWalletPage: (walletCursor: string | null) => Promise<ActivityPage>
  /** The whole Lightning activity, as `lightning.activity` returns it (read anew per page). */
  lightning: readonly LightningActivityItem[]
  /**
   * Every transaction of the wallet, every asset's: a node transaction among them only ever
   * shows on the wallet's entry, whichever page that lands on.
   */
  walletTxids: ReadonlySet<string>
}

/** Where the Lightning side of the previous pages stopped: its last item's time and id. */
type LightningMark = { at: number; id: string }

const cursorSchema = z.object({
  lightningAfter: z.object({ at: z.number(), id: z.string() }).nullable(),
  walletCursor: z.string(),
})

function readCursor(cursor: string | null): {
  walletCursor: string | null
  lightningAfter: LightningMark | null
} {
  if (cursor === null) return { lightningAfter: null, walletCursor: null }

  return cursorSchema.parse(JSON.parse(cursor))
}

function isPendingLightning(item: LightningActivityItem): boolean {
  switch (item.kind) {
    case 'payment':
      return item.detail.status === 'pending'
    case 'bolt12-payment':
      return true
    case 'invoice':
      return false
    case 'node-transaction':
      return item.activity.transaction.blockHeight === null
    case 'operation':
      return item.operation.status !== 'done'
  }
}

/** Stable across refetches: a payment and an invoice may share a payment hash. */
function idOf(item: LightningActivityItem): string {
  switch (item.kind) {
    case 'payment':
      return `payment:${item.detail.paymentHash}`
    case 'bolt12-payment':
      return `bolt12:${item.payment.createdAt}:${item.payment.request}`
    case 'invoice':
      return `invoice:${item.invoice.paymentHash}`
    case 'node-transaction':
      return `transaction:${item.activity.transaction.txid}`
    case 'operation':
      return `operation:${item.operation.id}`
  }
}

/** Newest first; equal times by id, so the order is total. */
function compareTimed(a: LightningMark, b: LightningMark): number {
  return b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
}

const markOf = (item: LightningActivityItem): LightningMark => ({ at: item.at, id: idOf(item) })

/** Pending items first (payments, BOLT12 payments, unconfirmed transactions), then newest first. */
export function sortLightningActivity(
  items: readonly LightningActivityItem[],
): LightningActivityItem[] {
  return items
    .slice()
    .sort(
      (a, b) =>
        Number(isPendingLightning(b)) - Number(isPendingLightning(a)) ||
        compareTimed(markOf(a), markOf(b)),
    )
}

/**
 * One page of the wallet's and Lightning's activity together. Pending items of both come on the
 * first page. A Lightning item joins once its time reaches the oldest wallet transaction loaded so
 * far, so a later wallet page never holds something newer than it; once the wallet has no next
 * page, the remaining Lightning items follow. Wallet timestamps are Unix seconds, Lightning ones
 * milliseconds.
 *
 * The cursor marks the last Lightning item by time and id, not by position, so a Lightning list
 * read anew between pages (a payment completing, a new invoice paid) neither skips nor repeats
 * the items after the mark. Items newer than the mark appear when the feed reloads from the top.
 */
export async function mergeActivityPage({
  cursor,
  lightning,
  loadWalletPage,
  walletTxids,
}: MergeActivityPageInput): Promise<MergedActivityPage> {
  const { lightningAfter, walletCursor } = readCursor(cursor)
  const page = await loadWalletPage(walletCursor)
  // The transactions the operations stand for, on either side: none shows by itself.
  const operationTxids = new Set(
    lightning.flatMap(item =>
      item.kind === 'operation' ? item.operation.steps.flatMap(({ txid }) => txid ?? []) : [],
    ),
  )
  const nodeByTxid = new Map(
    lightning.flatMap(item =>
      item.kind === 'node-transaction'
        ? [[item.activity.transaction.txid, item.activity] as const]
        : [],
    ),
  )
  const sorted = sortLightningActivity(
    lightning.filter(item => {
      if (item.kind !== 'node-transaction') return true

      const { txid } = item.activity.transaction

      return !walletTxids.has(txid) && !operationTxids.has(txid)
    }),
  )
  const walletItem = (entry: ActivityEntry): MergedActivityItem => ({
    entry,
    node: nodeByTxid.get(entry.txid) ?? null,
    source: 'wallet',
  })
  const pendingLightning = cursor === null ? sorted.filter(isPendingLightning) : []
  // The wallet page bounds it in time.
  const oldestWalletAt = Math.min(
    ...page.items.flatMap(entry => (entry.timestamp === null ? [] : [entry.timestamp * 1000])),
  )
  const walletEntries = page.items.filter(({ txid }) => !operationTxids.has(txid))
  const confirmedWallet = walletEntries.filter(entry => entry.timestamp !== null)
  const confirmedLightning = sorted.filter(
    item =>
      !isPendingLightning(item) &&
      (lightningAfter === null || compareTimed(markOf(item), lightningAfter) > 0) &&
      (page.nextCursor === null || item.at >= oldestWalletAt),
  )
  const items: MergedActivityItem[] = [
    ...walletEntries.filter(entry => entry.timestamp === null).map(walletItem),
    ...pendingLightning.map(item => ({ item, source: 'lightning' as const })),
  ]
  let walletIndex = 0
  let lightningIndex = 0

  while (walletIndex < confirmedWallet.length || lightningIndex < confirmedLightning.length) {
    const entry = confirmedWallet[walletIndex]
    const item = confirmedLightning[lightningIndex]

    if (entry && (!item || entry.timestamp! * 1000 >= item.at)) {
      items.push(walletItem(entry))
      walletIndex += 1
    } else if (item) {
      items.push({ item, source: 'lightning' })
      lightningIndex += 1
    }
  }

  const last = confirmedLightning[confirmedLightning.length - 1]

  return {
    isScanned: page.isScanned,
    items,
    nextCursor:
      page.nextCursor === null
        ? null
        : JSON.stringify({
            lightningAfter: last ? markOf(last) : lightningAfter,
            walletCursor: page.nextCursor,
          }),
  }
}
