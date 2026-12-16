import { type HeldTransaction, hostOf, type WalletScope } from '@repo/wallet-core'
import { LockIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useActionLabel } from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { formatDateDiff } from '@/helpers/formatters'

type Props = {
  held: HeldTransaction
  scope: WalletScope
  onPress: () => void
}

/** A transaction a dapp had signed but not sent, its coins still locked. */
export function HeldRow({ held, scope, onPress }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scope)
  const actionLabel = useActionLabel()
  const [holding] = held.holding
  const host = hostOf(held.origin)
  const action = actionLabel(held.action)

  return (
    <ActivityRow
      icon={LockIcon}
      title={
        host === null
          ? t('{{action}} · a dapp', { action })
          : t('{{action}} · {{host}}', { action, host })
      }
      description={t('Signed {{time}}, not sent', { time: formatDateDiff(new Date(held.at)) })}
      amount={holding && amounts.formatAmount(holding.amount, holding.assetId, false)}
      onPress={onPress}
    />
  )
}
