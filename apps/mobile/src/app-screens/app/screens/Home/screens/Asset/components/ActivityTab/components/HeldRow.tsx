import { type HeldTransaction, hostOf, type WalletScope } from '@repo/wallet-core'
import { router } from 'expo-router'
import { LockIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { entryTransitionTag } from '@/app-screens/app/screens/Home/entry-mark'
import { useActionLabel } from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { formatDateDiff } from '@/helpers/formatters'

type Props = {
  held: HeldTransaction
  scope: WalletScope
}

/**
 * A transaction a dapp had signed but not sent, its coins still locked. Pressing it opens the
 * transaction's page, its mark growing into the page's head.
 */
export function HeldRow({ held, scope }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scope)
  const actionLabel = useActionLabel()
  const [holding] = held.holding
  const host = hostOf(held.origin)
  const action = actionLabel(held.action)

  return (
    <ActivityRow
      icon={LockIcon}
      markTransition={{ tag: entryTransitionTag(held.txid) }}
      title={
        host === null
          ? t('{{action}} · a dapp', { action })
          : t('{{action}} · {{host}}', { action, host })
      }
      description={t('Signed {{time}}, not sent', { time: formatDateDiff(new Date(held.at)) })}
      amount={holding && amounts.formatAmount(holding.amount, holding.assetId, false)}
      // The pressed row holds the mark that animates, so it pushes the page itself (no `Link`).
      onPress={() => {
        if (holding) {
          router.push({
            pathname: '/transaction',
            params: { assetId: holding.assetId, txid: held.txid },
          })
        }
      }}
    />
  )
}
