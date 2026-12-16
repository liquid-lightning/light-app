import { type ActivityEntry, type AssetId, hostOf } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { TransactionSheetContent } from '@/app-screens/app/screens/Home/components/TransactionSheetContent'
import {
  useActionLabel,
  useLightningMoveLabel,
} from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { assetReference } from '@/helpers/caip'

type Props = {
  entry: ActivityEntry
  /** The network the activity is on, with the account. */
  scopedChain: ScopedChain
  /** The asset the list is about. */
  assetId: AssetId
}

/**
 * The details of a scanned or just-sent transaction, seen from one asset: it
 * is about that asset's change, names its direction and always lists the fee.
 */
export function EntrySheetContent({ entry, scopedChain, assetId }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scopedChain.scope)
  const dates = useActivityDates()
  const actionLabel = useActionLabel()
  const lightningMoveLabel = useLightningMoveLabel()

  const amount = entry.changes.find(change => change.assetId === assetId)?.amount ?? '0'
  // A transfer the scan has not reported yet carries no fee ('0').
  const fee =
    entry.fee !== '0' && amounts.nativeAsset
      ? amounts.formatAmount(entry.fee, amounts.nativeAsset.assetId, false)
      : null
  const lightningMove = entry.label ? lightningMoveLabel(entry.label) : null
  const explorerUrl = explorerTxUrl(scopedChain.chain, entry.txid)
  const unlistedAssetIds = [
    ...new Set(entry.changes.map(change => change.assetId).filter(id => !amounts.isListed(id))),
  ]

  return (
    <TransactionSheetContent
      headline={amounts.formatAmount(amount, assetId, true)}
      rows={
        <>
          {lightningMove !== null && <DetailRow label={t('Action')} value={lightningMove} />}
          {entry.label && lightningMove === null && (
            <>
              <DetailRow
                label={t('Dapp')}
                value={hostOf(entry.label.origin) ?? entry.label.origin}
              />
              <DetailRow label={t('Action')} value={actionLabel(entry.label.action)} />
            </>
          )}
          <DetailRow
            label={t('Direction')}
            value={amount.startsWith('-') ? t('Sent') : t('Received')}
          />
          <DetailRow label={t('Status')}>
            {entry.timestamp === null && (
              <Chip size='sm' color='warning'>
                {t('Pending')}
              </Chip>
            )}
            {entry.timestamp !== null && (
              <Chip size='sm' color='success'>
                {t('Confirmed')}
              </Chip>
            )}
          </DetailRow>
          <DetailRow
            label={t('Date')}
            value={
              entry.timestamp === null
                ? t('Waiting for the confirmation')
                : dates.date(entry.timestamp * 1000)
            }
          />
          {entry.changes.length > 1 &&
            entry.changes.map(change => (
              <DetailRow
                key={change.assetId}
                label={change.amount.startsWith('-') ? t('Sent') : t('Received')}
                value={amounts.formatAmount(change.amount, change.assetId, false)}
              />
            ))}
          <DetailRow label={t('Network fee')} value={fee ?? '-'} />
        </>
      }
      copies={
        <>
          {unlistedAssetIds.map(unlistedAssetId => (
            <CopyCard
              key={unlistedAssetId}
              label={t('Asset ID')}
              value={assetReference(unlistedAssetId)}
              copiedMessage={t('Asset ID copied')}
              note={t('No verified registry entry. The amount is in raw units.')}
            />
          ))}
          <CopyCard
            label={t('Transaction ID')}
            value={entry.txid}
            copiedMessage={t('Transaction ID copied')}
          />
        </>
      }
    >
      {explorerUrl && <ExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </TransactionSheetContent>
  )
}
