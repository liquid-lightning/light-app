import type {
  ActivityEntry,
  AssetId,
  MergedActivityItem,
  PendingTransfer,
  WalletScope,
} from '@repo/wallet-core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'

/** One row of the feed: a wallet transaction or a Lightning payment or paid invoice. */
export type FeedItem = MergedActivityItem

// A transfer sent from this app, shown as the entry the scan will report.
function toPendingEntry(transfer: PendingTransfer): ActivityEntry {
  return {
    changes: [{ amount: `-${transfer.amount}`, assetId: transfer.assetId }],
    fee: '0',
    timestamp: null,
    txid: transfer.txid,
  }
}

const isPending = (item: FeedItem) =>
  item.source === 'wallet'
    ? item.entry.timestamp === null
    : item.item.kind === 'payment' && item.item.detail.status === 'pending'

/**
 * The activity of one asset (`assetId`) of an account on a network. `pending`
 * holds what has no outcome yet: transfers sent from this app that the scan
 * does not show, then the feed's pending rows (scanned unconfirmed entries and
 * Lightning payments in flight). `confirmed` is the rest, newest first.
 *
 * Once Lightning is on, the feed is the core's merged activity: the asset's
 * wallet transactions with the account's Lightning payments and paid invoices
 * of the asset. Should that fail with nothing loaded, the wallet's own
 * activity stands in and `lightningFailure` says why.
 */
export function useActivityFeed(scope: WalletScope, assetId: AssetId) {
  // Lightning names assets by their raw id, the CAIP-19 reference.
  const pendingTransfers = useQuery(walletQueries.pendingTransfers(scope))
  const lightning = useLightning(scope)
  const merged = useInfiniteQuery({
    ...lightningQueries.activity(scope, assetId),
    enabled: lightning.isEnabled,
  })
  const mergedFailed = merged.isError && merged.data === undefined
  const showsLightning = lightning.isEnabled && !mergedFailed
  const walletHistory = useInfiniteQuery({
    ...walletQueries.activity(scope, assetId),
    enabled: !showsLightning,
  })
  const history = showsLightning ? merged : walletHistory

  const items: FeedItem[] = showsLightning
    ? (merged.data?.pages.flatMap(page =>
        page.items.filter(
          item =>
            item.source === 'wallet' ||
            (item.item.kind === 'payment'
              ? item.item.detail.assetId
              : item.item.invoice.assetId) === assetId,
        ),
      ) ?? [])
    : (walletHistory.data?.pages.flatMap(page =>
        page.items.map((entry): FeedItem => ({ source: 'wallet', entry })),
      ) ?? [])

  const scannedTxids = new Set(
    items.flatMap(item => (item.source === 'wallet' ? [item.entry.txid] : [])),
  )
  const unscannedTransfers = (pendingTransfers.data ?? [])
    .filter(transfer => transfer.assetId === assetId && !scannedTxids.has(transfer.txid))
    .map((transfer): FeedItem => ({ source: 'wallet', entry: toPendingEntry(transfer) }))

  return {
    /** The feed's source, which its loading and failure follow. */
    history,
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
