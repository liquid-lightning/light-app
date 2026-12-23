import {
  type ActivityEntry,
  type AssetId,
  hostOf,
  type LightningNodeActivity,
} from '@repo/wallet-core'
import { ListGroup } from 'heroui-native'
import { ExternalLinkIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { CopyFactRow } from '@/app-screens/app/components/CopyFactRow'
import { entryIconOf, isLightningMove, isSwap } from '@/app-screens/app/screens/Home/entry-mark'
import {
  useActionLabel,
  useLightningMoveLabel,
} from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { openExplorer } from '@/common/open-explorer'
import { useActivityDates } from '@/common/use-activity-dates'
import { assetReference } from '@/helpers/caip'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiLinkButtonMuted from '@/ui/UiLinkButton/muted'
import { UiPage } from '@/ui/UiPage'

import { TransactionHead } from './TransactionHead'

type Props = {
  entry: ActivityEntry
  /** The node's side when the transaction moved money between the wallet and the node. */
  node: LightningNodeActivity | null
  /** The network the transaction is on, with the account. */
  scopedChain: ScopedChain
  /** The asset the transaction is told from. */
  assetId: AssetId
}

/**
 * A scanned or just-sent transaction told from one asset: its head (the sign says the
 * direction), then its facts, then the explorer.
 */
export function EntryDetails({ entry, node, scopedChain, assetId }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scopedChain.scope)
  const dates = useActivityDates()
  const actionLabel = useActionLabel()
  const lightningMoveLabel = useLightningMoveLabel()

  const amount = entry.changes.find(change => change.assetId === assetId)?.amount ?? '0'
  const isSent = amount.startsWith('-')
  const isReceive = entry.changes.every(change => !change.amount.startsWith('-'))
  const otherChanges = entry.changes.filter(change => change.assetId !== assetId)
  const explorerUrl = explorerTxUrl(scopedChain.chain, entry.txid)
  const unlistedAssetIds = [
    ...new Set(entry.changes.map(change => change.assetId).filter(id => !amounts.isListed(id))),
  ]

  const title = (() => {
    const label = entry.label

    if (isLightningMove(entry, node)) {
      const move = label ? lightningMoveLabel(label) : null
      if (move !== null) return move

      return isSent ? t('Top up Lightning') : t('Withdraw from Lightning')
    }

    if (label) {
      const action = actionLabel(label.action)
      const host = hostOf(label.origin)

      return host === null
        ? t('{{action}} · a dapp', { action })
        : t('{{action}} · {{host}}', { action, host })
    }

    if (isSwap(entry)) return t('Swap')

    return isSent ? t('Sent') : t('Received')
  })()

  // A receive's fee is the sender's; a transfer the scan has not reported yet carries none ('0').
  const fee = (() => {
    if (isReceive) return t('Paid by the sender')
    if (entry.fee === '0' || !amounts.nativeAsset) return null

    return amounts.formatAmount(entry.fee, amounts.nativeAsset.assetId, false)
  })()

  return (
    <UiPage>
      <TransactionHead
        txid={entry.txid}
        icon={entryIconOf(entry, node, assetId)}
        title={title}
        amount={amounts.amountParts(amount, assetId, true)}
        status={
          entry.timestamp === null
            ? { label: t('Pending'), color: 'warning' }
            : { label: t('Confirmed'), color: 'success' }
        }
        date={
          entry.timestamp === null
            ? t('Waiting for the confirmation')
            : dates.date(entry.timestamp * 1000)
        }
      />

      <ListGroup>
        <DetailRow label={t('Network')} value={scopedChain.chain.name} />
        {fee !== null && <DetailRow label={t('Fee')} value={fee} />}
        {otherChanges.map(change => (
          <DetailRow
            key={change.assetId}
            label={change.amount.startsWith('-') ? t('Sent') : t('Received')}
            value={amounts.formatAmount(change.amount, change.assetId, false)}
          />
        ))}
        <CopyFactRow
          label={t('Transaction ID')}
          value={entry.txid}
          copiedMessage={t('Transaction ID copied')}
        />
      </ListGroup>

      {unlistedAssetIds.map(unlistedAssetId => (
        <CopyCard
          key={unlistedAssetId}
          label={t('Asset ID')}
          value={assetReference(unlistedAssetId)}
          copiedMessage={t('Asset ID copied')}
          note={t('No verified registry entry. The amount is in raw units.')}
        />
      ))}

      {explorerUrl && (
        <UiLinkButtonMuted
          className='self-center'
          leading={<UiLucideIcon as={ExternalLinkIcon} size={16} className='text-muted' />}
          onPress={() => openExplorer(explorerUrl)}
        >
          {t('View on explorer')}
        </UiLinkButtonMuted>
      )}
    </UiPage>
  )
}
