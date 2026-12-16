import type { ActivityEntry, AssetId, WalletScope } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { shortId } from '@/helpers/formatters'

type Props = {
  entry: ActivityEntry
  scope: WalletScope
  /** The asset the list is about. */
  assetId: AssetId
  onPress: () => void
}

/** A transaction seen from one asset: whether it sent or received that asset, and when. */
export function AssetEntryRow({ entry, scope, assetId, onPress }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scope)
  const dates = useActivityDates()

  const amount = entry.changes.find(change => change.assetId === assetId)?.amount ?? '0'
  const isSent = amount.startsWith('-')
  // The first six and last four characters, as the extension shortens a txid.
  const txid = shortId(entry.txid, 6, 4)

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
      amount={amounts.formatAmount(amount, assetId, true)}
      amountCaption={entry.timestamp === null ? undefined : dates.time(entry.timestamp * 1000)}
      onPress={onPress}
    />
  )
}
