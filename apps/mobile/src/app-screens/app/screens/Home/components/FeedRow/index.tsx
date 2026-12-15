import type { ActivityEntry } from '@repo/wallet-core'

import type { FeedItem } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'

import { AssetEntryRow } from './components/AssetEntryRow'
import { EntryRow } from './components/EntryRow'
import { LightningRow } from './components/LightningRow'

type Props = {
  item: FeedItem
  /** The asset the activity is told from, or every asset's (`null`). */
  rawAssetId: string | null
  /** Names the on-chain rail, while the feed mixes in Lightning rows. */
  showsRail: boolean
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
 * One row of the activity feed: a Lightning payment or invoice, or a wallet
 * transaction, told from one asset's side when the feed is that asset's.
 */
export function FeedRow({ item, rawAssetId, showsRail, onOpenEntry }: Props) {
  if (item.source === 'lightning') return <LightningRow item={item.item} />

  const { entry } = item

  if (rawAssetId !== null) {
    return (
      <AssetEntryRow entry={entry} rawAssetId={rawAssetId} onPress={() => onOpenEntry(entry)} />
    )
  }

  return <EntryRow entry={entry} showsRail={showsRail} onPress={() => onOpenEntry(entry)} />
}
