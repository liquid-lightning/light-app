import type { ActivityEntry } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useActivityDates } from '@/app-screens/app/screens/Home/components/ActivityList/hooks/use-activity-dates'
import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'

// The first six and last four characters, as the extension shortens a txid.
function shortTxid(txid: string) {
  if (txid.length <= 11) return txid

  return `${txid.slice(0, 6)}…${txid.slice(-4)}`
}

type Props = {
  entry: ActivityEntry
  /** The asset the list is about. */
  rawAssetId: string
  onPress: () => void
}

/** A transaction seen from one asset: whether it sent or received that asset, and when. */
export function AssetEntryRow({ entry, rawAssetId, onPress }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts()
  const dates = useActivityDates()

  const amountSats =
    entry.changes.find(change => change.rawAssetId === rawAssetId)?.amountSats ?? '0'
  const isSent = amountSats.startsWith('-')
  const txid = shortTxid(entry.txid)

  return (
    <ActivityRow
      icon={isSent ? ArrowUpRightIcon : ArrowDownLeftIcon}
      title={isSent ? t('Sent') : t('Received')}
      badge={
        entry.timestamp === null && (
          <Chip size='sm' color='warning'>
            {t('Pending')}
          </Chip>
        )
      }
      description={isSent ? t('To: {{txid}}', { txid }) : t('From: {{txid}}', { txid })}
      amount={amounts.formatAmount(amountSats, rawAssetId, true)}
      amountCaption={entry.timestamp === null ? undefined : dates.time(entry.timestamp)}
      onPress={onPress}
    />
  )
}
