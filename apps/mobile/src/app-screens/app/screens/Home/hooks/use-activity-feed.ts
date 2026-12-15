import type { ActivityEntry, MergedActivityItem, PendingTransfer } from '@repo/wallet-core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries, type WalletScope } from '@/api/modules/wallet'
import { useLightning } from '@/common/Lightning/use-lightning'

/** One row of the feed: a wallet transaction or a Lightning payment or paid invoice. */
export type FeedItem = MergedActivityItem

// A transfer sent from this app, shown as the entry the scan will report.
function toPendingEntry(transfer: PendingTransfer): ActivityEntry {
  return {
    changes: [{ amountSats: `-${transfer.amountSats}`, rawAssetId: transfer.rawAssetId }],
    feeSats: '0',
    timestamp: null,
    txid: transfer.txid,
  }
}

const isPending = (item: FeedItem) =>
  item.source === 'wallet'
    ? item.entry.timestamp === null
    : item.item.kind === 'payment' && item.item.detail.status === 'pending'

/**
 * The activity of the selected account and network, for every asset or one
 * (`rawAssetId`). `pending` holds what has no outcome yet: transfers sent from
 * this app that the scan does not show, then the feed's pending rows (scanned
 * unconfirmed entries and Lightning payments in flight). `confirmed` is the
 * rest, newest first.
 *
 * Once Lightning is on, the feed is the core's merged activity: every wallet
 * transaction with the account's Lightning payments and paid invoices (one
 * asset's only on an asset's page). Should that fail with nothing loaded,
 * the wallet's own activity stands in and `lightningFailure` says why.
 */
export function useActivityFeed(scope: WalletScope, rawAssetId: string | null) {
  const pendingTransfers = useQuery(walletQueries.pendingTransfers(scope))
  const lightning = useLightning(scope)
  const merged = useInfiniteQuery({
    ...lightningQueries.activity(scope, rawAssetId),
    enabled: lightning.isEnabled,
  })
  const mergedFailed = merged.isError && merged.data === undefined
  const showsLightning = lightning.isEnabled && !mergedFailed
  const walletHistory = useInfiniteQuery({
    ...walletQueries.activity(scope, rawAssetId),
    enabled: !showsLightning,
  })
  const history = showsLightning ? merged : walletHistory

  const items: FeedItem[] = showsLightning
    ? (merged.data?.pages.flatMap(page =>
        page.items.filter(
          item =>
            rawAssetId === null ||
            item.source === 'wallet' ||
            (item.item.kind === 'payment'
              ? item.item.detail.rawAssetId
              : item.item.invoice.rawAssetId) === rawAssetId,
        ),
      ) ?? [])
    : (walletHistory.data?.pages.flatMap(page =>
        page.items.map((entry): FeedItem => ({ source: 'wallet', entry })),
      ) ?? [])

  const scannedTxids = new Set(
    items.flatMap(item => (item.source === 'wallet' ? [item.entry.txid] : [])),
  )
  const unscannedTransfers = (pendingTransfers.data ?? [])
    .filter(
      transfer =>
        (rawAssetId === null || transfer.rawAssetId === rawAssetId) &&
        !scannedTxids.has(transfer.txid),
    )
    .map((transfer): FeedItem => ({ source: 'wallet', entry: toPendingEntry(transfer) }))

  return {
    /** The feed's source, which its loading and failure follow. */
    history,
    /** Lightning rows are mixed in: rows name their rail. */
    showsLightning,
    /** Lightning's side failed with nothing to show; the wallet's rows still do. */
    lightningFailure:
      lightning.isEnabled && mergedFailed
        ? { error: merged.error, retry: () => void merged.refetch() }
        : null,
    isFetchingNextPage: history.isFetchingNextPage,
    fetchNextPage: () => {
      if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage()
    },
    pending: [...unscannedTransfers, ...items.filter(isPending)],
    confirmed: items.filter(item => !isPending(item)),
  }
}

/** What waits: held transactions plus pending activity (Lightning payments in flight too), across assets. */
export function useWaitingCount(scope: WalletScope) {
  const { pending } = useActivityFeed(scope, null)
  const held = useQuery(walletQueries.heldTransactions(scope))

  return pending.length + (held.data?.length ?? 0)
}
