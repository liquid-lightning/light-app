import { z } from 'zod'

import type { ActivityEntry, ActivityPage } from '../accounts/types'
import type { LightningActivityItem } from './contract'

export type MergedActivityItem =
  | { source: 'wallet'; entry: ActivityEntry }
  | { source: 'lightning'; item: LightningActivityItem }

export type MergedActivityPage = { items: MergedActivityItem[]; nextCursor: string | null }

export type MergeActivityPageInput = {
  /** A previous page's `nextCursor`; null for the first page. */
  cursor: string | null
  /** The wallet's activity page at its own cursor. */
  loadWalletPage: (walletCursor: string | null) => Promise<ActivityPage>
  /** Which wallet entries the merged page shows; the others still bound the page in time. */
  showsWalletEntry: (entry: ActivityEntry) => boolean
  /** The whole Lightning activity, as `lightning.activity` returns it (read anew per page). */
  lightning: readonly LightningActivityItem[]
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
  return item.kind === 'payment' && item.detail.status === 'pending'
}

/** Stable across refetches: a payment and an invoice may share a payment hash. */
function idOf(item: LightningActivityItem): string {
  return item.kind === 'payment'
    ? `payment:${item.detail.paymentHash}`
    : `invoice:${item.invoice.paymentHash}`
}

/** Newest first; equal times by id, so the order is total. */
function compareTimed(a: LightningMark, b: LightningMark): number {
  return b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
}

const markOf = (item: LightningActivityItem): LightningMark => ({ at: item.at, id: idOf(item) })

/** Pending payments first, then newest first (equal times by id). */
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
  showsWalletEntry,
}: MergeActivityPageInput): Promise<MergedActivityPage> {
  const { lightningAfter, walletCursor } = readCursor(cursor)
  const page = await loadWalletPage(walletCursor)
  const sorted = sortLightningActivity(lightning)
  const pendingLightning = cursor === null ? sorted.filter(isPendingLightning) : []
  // The whole wallet page bounds it in time, shown entries or not.
  const oldestWalletAt = Math.min(
    ...page.items.flatMap(entry => (entry.timestamp === null ? [] : [entry.timestamp * 1000])),
  )
  const shown = page.items.filter(showsWalletEntry)
  const confirmedWallet = shown.filter(entry => entry.timestamp !== null)
  const confirmedLightning = sorted.filter(
    item =>
      !isPendingLightning(item) &&
      (lightningAfter === null || compareTimed(markOf(item), lightningAfter) > 0) &&
      (page.nextCursor === null || item.at >= oldestWalletAt),
  )
  const items: MergedActivityItem[] = [
    ...shown
      .filter(entry => entry.timestamp === null)
      .map(entry => ({ entry, source: 'wallet' as const })),
    ...pendingLightning.map(item => ({ item, source: 'lightning' as const })),
  ]
  let walletIndex = 0
  let lightningIndex = 0

  while (walletIndex < confirmedWallet.length || lightningIndex < confirmedLightning.length) {
    const entry = confirmedWallet[walletIndex]
    const item = confirmedLightning[lightningIndex]

    if (entry && (!item || entry.timestamp! * 1000 >= item.at)) {
      items.push({ entry, source: 'wallet' })
      walletIndex += 1
    } else if (item) {
      items.push({ item, source: 'lightning' })
      lightningIndex += 1
    }
  }

  const last = confirmedLightning[confirmedLightning.length - 1]

  return {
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
