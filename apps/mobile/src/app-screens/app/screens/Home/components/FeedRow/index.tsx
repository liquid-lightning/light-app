import type { ActivityEntry, AssetId, WalletScope } from '@repo/wallet-core'

import type { FeedItem } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'

import { AssetEntryRow } from './components/AssetEntryRow'
import { LightningRow } from './components/LightningRow'

type Props = {
  item: FeedItem
  /** The account and network the feed is of. */
  scope: WalletScope
  /** The asset the activity is told from. */
  assetId: AssetId
  onOpenEntry: (entry: ActivityEntry) => void
}

/** A key per row: a payment and an invoice may share a payment hash; wallet txids are their own namespace. */
export function feedItemKey(item: FeedItem) {
  if (item.source === 'wallet') return `entry-${item.entry.txid}`

  return item.item.kind === 'payment'
    ? `payment-${item.item.detail.paymentHash}`
    : `invoice-${item.item.invoice.paymentHash}`
}

/**
 * One row of an asset's activity feed: a Lightning payment or invoice, or a wallet transaction
 * told from the asset's side.
 */
export function FeedRow({ item, scope, assetId, onOpenEntry }: Props) {
  if (item.source === 'lightning') return <LightningRow item={item.item} scope={scope} />

  const { entry } = item

  return (
    <AssetEntryRow
      entry={entry}
      scope={scope}
      assetId={assetId}
      onPress={() => onOpenEntry(entry)}
    />
  )
}
