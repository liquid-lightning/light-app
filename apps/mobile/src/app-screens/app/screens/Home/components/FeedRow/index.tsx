import type { AssetId, WalletScope } from '@repo/wallet-core'

import type { FeedItem } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'

import { AssetEntryRow } from './components/AssetEntryRow'
import { LightningRow } from './components/LightningRow'

type Props = {
  item: FeedItem
  /** The account and network the feed is of. */
  scope: WalletScope
  /** The asset the activity is told from. */
  assetId: AssetId
}

/** A key per row: a payment and an invoice may share a payment hash; wallet txids are their own namespace. */
export function feedItemKey(item: FeedItem) {
  if (item.source === 'wallet') return `entry-${item.entry.txid}`

  const { item: lightning } = item

  switch (lightning.kind) {
    case 'payment':
      return `payment-${lightning.detail.paymentHash}`
    case 'bolt12-payment':
      return `bolt12-${lightning.payment.createdAt}-${lightning.payment.request}`
    case 'invoice':
      return `invoice-${lightning.invoice.paymentHash}`
    case 'node-transaction':
      return `node-${lightning.activity.transaction.txid}`
    case 'operation':
      return `operation-${lightning.operation.id}`
  }
}

/**
 * One row of an asset's activity feed: a Lightning item, or a wallet transaction
 * told from the asset's side. Each opens its page.
 */
export function FeedRow({ item, scope, assetId }: Props) {
  if (item.source === 'lightning') {
    return <LightningRow item={item.item} scope={scope} />
  }

  return <AssetEntryRow entry={item.entry} node={item.node} scope={scope} assetId={assetId} />
}
