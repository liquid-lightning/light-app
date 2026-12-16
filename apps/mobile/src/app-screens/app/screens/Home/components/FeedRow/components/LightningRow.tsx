import type { LightningActivityItem, LightningScope } from '@repo/wallet-core'
import { HourglassIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { PaymentStatusChip } from '@/app-screens/app/screens/Home/components/LightningRecordStatusChips'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'

type Props = {
  item: LightningActivityItem
  scope: LightningScope
}

/**
 * A Lightning payment or paid invoice, as light-app lists them
 * (`InvoicesTab.kt:240-310`, `MainTab.kt:120-140`): the description when it
 * has one, a payment in flight as "Payment pending". Pressing it opens its page.
 */
export function LightningRow({ item, scope }: Props) {
  const { t } = useTranslation()
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const when = t('Lightning · {{when}}', { when: dates.time(item.at) })

  if (item.kind === 'invoice') {
    const { invoice } = item
    const asset = assets.find(invoice.assetId)
    const received = invoice.received ?? invoice.amount

    return (
      <ActivityRow
        icon={ZapIcon}
        title={invoice.description?.trim() || t('Received')}
        description={when}
        amount={
          asset && received !== null
            ? format(received, asset, { hideable: false, sign: 'in' })
            : undefined
        }
        href={{
          pathname: '/lightning/[chainId]/invoice/[paymentHash]',
          params: { chainId: scope.chainId, paymentHash: invoice.paymentHash },
        }}
      />
    )
  }

  const { detail } = item
  const asset = assets.find(detail.assetId)
  const isPending = detail.status === 'pending'
  const description = detail.description?.trim()

  return (
    <ActivityRow
      icon={isPending ? HourglassIcon : ZapIcon}
      title={isPending ? t('Payment pending') : description || t('Sent')}
      description={isPending && description ? description : when}
      amount={
        asset && detail.amount !== null
          ? format(detail.amount, asset, { hideable: false, sign: 'out' })
          : undefined
      }
      // A completed payment is the usual case and goes unmarked, as wallet rows do.
      badge={detail.status !== 'complete' && <PaymentStatusChip status={detail.status} />}
      href={{
        pathname: '/lightning/[chainId]/payment/[paymentHash]',
        params: { chainId: scope.chainId, paymentHash: detail.paymentHash },
      }}
    />
  )
}
