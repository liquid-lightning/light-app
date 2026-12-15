import { type ActivityEntry, hostOf } from '@repo/wallet-core'
import { ArrowDownLeftIcon, ArrowLeftRightIcon, ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import {
  useActionLabel,
  useLightningMoveLabel,
} from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'

type Props = {
  entry: ActivityEntry
  /** Names the on-chain rail, while the list mixes in Lightning rows. */
  showsRail: boolean
  onPress: () => void
}

/**
 * A scanned or just-sent transaction: a dapp action, a move between the
 * wallet and Lightning, a send or a receipt.
 */
export function EntryRow({ entry, showsRail, onPress }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts()
  const dates = useActivityDates()
  const actionLabel = useActionLabel()
  const lightningMoveLabel = useLightningMoveLabel()

  const spends = entry.changes.some(change => change.amountSats.startsWith('-'))
  const change = amounts.primaryChange(entry)
  const when =
    entry.timestamp === null
      ? t('Waiting for the confirmation')
      : dates.time(entry.timestamp * 1000)

  const icon = (() => {
    if (entry.label) return ArrowLeftRightIcon

    return spends ? ArrowUpRightIcon : ArrowDownLeftIcon
  })()

  const title = (() => {
    if (entry.label) {
      const lightningMove = lightningMoveLabel(entry.label)

      if (lightningMove !== null) return lightningMove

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
      description={showsRail ? t('On-chain · {{when}}', { when }) : when}
      amount={change && amounts.formatAmount(change.amountSats, change.rawAssetId, true)}
      onPress={onPress}
    />
  )
}
