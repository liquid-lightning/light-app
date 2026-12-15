import { type ActivityEntry, hostOf, liquidExplorerTxUrl } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import {
  SheetCopyCard,
  SheetDetailRow,
  SheetExplorerButton,
  TransactionSheetContent,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import {
  useActionLabel,
  useLightningMoveLabel,
} from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'

type Props = {
  entry: ActivityEntry
  /** The asset the list is about, or `null` when it lists every asset. */
  rawAssetId: string | null
}

/**
 * The details of a scanned or just-sent transaction. Seen from one asset, it
 * is about that asset's change, names its direction and always lists the fee.
 */
export function EntrySheetContent({ entry, rawAssetId }: Props) {
  const { t } = useTranslation()
  const { chain } = useHome()
  const amounts = useActivityAmounts()
  const dates = useActivityDates()
  const actionLabel = useActionLabel()
  const lightningMoveLabel = useLightningMoveLabel()

  const primary =
    rawAssetId === null
      ? amounts.primaryChange(entry)
      : {
          amountSats:
            entry.changes.find(change => change.rawAssetId === rawAssetId)?.amountSats ?? '0',
          rawAssetId,
        }
  const spends = entry.changes.some(change => change.amountSats.startsWith('-'))
  // A transfer the scan has not reported yet carries no fee ('0').
  const fee =
    entry.feeSats !== '0' && amounts.nativeAsset
      ? amounts.formatAmount(entry.feeSats, amounts.nativeAsset.rawAssetId, false)
      : null
  const lightningMove = entry.label ? lightningMoveLabel(entry.label) : null
  const explorerUrl = liquidExplorerTxUrl(chain, entry.txid)
  const unlistedAssetIds = [
    ...new Set(entry.changes.map(change => change.rawAssetId).filter(id => !amounts.isListed(id))),
  ]

  return (
    <TransactionSheetContent
      headline={primary ? amounts.formatAmount(primary.amountSats, primary.rawAssetId, true) : ''}
      rows={
        <>
          {lightningMove !== null && <SheetDetailRow label={t('Action')} value={lightningMove} />}
          {entry.label && lightningMove === null && (
            <>
              <SheetDetailRow
                label={t('Dapp')}
                value={hostOf(entry.label.origin) ?? entry.label.origin}
              />
              <SheetDetailRow label={t('Action')} value={actionLabel(entry.label.action)} />
            </>
          )}
          {rawAssetId !== null && primary && (
            <SheetDetailRow
              label={t('Direction')}
              value={primary.amountSats.startsWith('-') ? t('Sent') : t('Received')}
            />
          )}
          <SheetDetailRow label={t('Status')}>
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
          </SheetDetailRow>
          <SheetDetailRow
            label={t('Date')}
            value={
              entry.timestamp === null
                ? t('Waiting for the confirmation')
                : dates.date(entry.timestamp * 1000)
            }
          />
          {entry.changes.length > 1 &&
            entry.changes.map(change => (
              <SheetDetailRow
                key={change.rawAssetId}
                label={change.amountSats.startsWith('-') ? t('Sent') : t('Received')}
                value={amounts.formatAmount(change.amountSats, change.rawAssetId, false)}
              />
            ))}
          {(rawAssetId !== null || (spends && fee !== null)) && (
            <SheetDetailRow label={t('Network fee')} value={fee ?? '-'} />
          )}
        </>
      }
      copies={
        <>
          {unlistedAssetIds.map(rawAssetId => (
            <SheetCopyCard
              key={rawAssetId}
              label={t('Asset ID')}
              value={rawAssetId}
              copiedMessage={t('Asset ID copied')}
              note={t('No verified registry entry. The amount is in raw units.')}
            />
          ))}
          <SheetCopyCard
            label={t('Transaction ID')}
            value={entry.txid}
            copiedMessage={t('Transaction ID copied')}
          />
        </>
      }
    >
      {explorerUrl && <SheetExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </TransactionSheetContent>
  )
}
