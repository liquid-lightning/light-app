import type { ActivityEntry, PendingTransfer } from '@repo/wallet-core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { walletQueries, type WalletScope } from '@/api/modules/wallet'

// A transfer sent from this app, shown as the entry the scan will report.
function toPendingEntry(transfer: PendingTransfer): ActivityEntry {
  return {
    changes: [{ amountSats: `-${transfer.amountSats}`, rawAssetId: transfer.rawAssetId }],
    feeSats: '0',
    timestamp: null,
    txid: transfer.txid,
  }
}

/**
 * The activity of the selected account and network, for every asset or one
 * (`rawAssetId`). `pending` holds what has no confirmation yet: transfers sent
 * from this app that the scan does not show, then scanned unconfirmed entries.
 */
export function useActivityFeed(scope: WalletScope, rawAssetId: string | null) {
  const history = useInfiniteQuery(walletQueries.activity(scope, rawAssetId))
  const pendingTransfers = useQuery(walletQueries.pendingTransfers(scope))

  const entries = history.data?.pages.flatMap(page => page.items) ?? []
  const scannedTxids = new Set(entries.map(entry => entry.txid))
  const unscannedTransfers = (pendingTransfers.data ?? [])
    .filter(
      transfer =>
        (rawAssetId === null || transfer.rawAssetId === rawAssetId) &&
        !scannedTxids.has(transfer.txid),
    )
    .map(toPendingEntry)

  return {
    history,
    pending: [...unscannedTransfers, ...entries.filter(entry => entry.timestamp === null)],
    confirmed: entries.filter(entry => entry.timestamp !== null),
  }
}

/** What waits on the chain: held transactions plus pending activity, across assets. */
export function useWaitingCount(scope: WalletScope) {
  const { pending } = useActivityFeed(scope, null)
  const held = useQuery(walletQueries.heldTransactions(scope))

  return pending.length + (held.data?.length ?? 0)
}
