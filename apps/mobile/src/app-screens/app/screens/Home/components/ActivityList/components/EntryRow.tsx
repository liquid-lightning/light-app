import { type ActivityEntry, hostOf } from '@repo/wallet-core'
import { ArrowDownLeftIcon, ArrowLeftRightIcon, ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useActivityDates } from '@/app-screens/app/screens/Home/components/ActivityList/hooks/use-activity-dates'
import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useActionLabel } from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'

type Props = {
  entry: ActivityEntry
  onPress: () => void
}

/** A scanned or just-sent transaction: a dapp action, a send or a receipt. */
export function EntryRow({ entry, onPress }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts()
  const dates = useActivityDates()
  const actionLabel = useActionLabel()

  const spends = entry.changes.some(change => change.amountSats.startsWith('-'))
  const change = amounts.primaryChange(entry)

  const icon = (() => {
    if (entry.label) return ArrowLeftRightIcon

    return spends ? ArrowUpRightIcon : ArrowDownLeftIcon
  })()

  const title = (() => {
    if (entry.label) {
      const host = hostOf(entry.label.origin)
      const action = actionLabel(entry.label.action)

      if (host === null) return t('{{action}} · a dapp', { action })

      return t('{{action}} · {{host}}', { action, host })
    }

    return spends ? t('Sent') : t('Received')
  })()

  return (
    <ActivityRow
      icon={icon}
      title={title}
      description={
        entry.timestamp === null ? t('Waiting for the confirmation') : dates.time(entry.timestamp)
      }
      amount={change && amounts.formatAmount(change.amountSats, change.rawAssetId, true)}
      onPress={onPress}
    />
  )
}
