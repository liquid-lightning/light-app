import type { LightningActivityItem } from '@repo/wallet-core'
import { router } from 'expo-router'
import { HourglassIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { PaymentStatusChip } from '@/app-screens/app/screens/Home/lightning/components/LightningRecordStatus'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'

type Props = {
  item: LightningActivityItem
}

/**
 * A Lightning payment or paid invoice, as light-app lists them
 * (`InvoicesTab.kt:240-310`, `MainTab.kt:120-140`): the description when it
 * has one, a payment in flight as "Payment pending". Pressing it opens its page.
 */
export function LightningRow({ item }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const when = t('Lightning · {{when}}', { when: dates.time(item.at) })

  if (item.kind === 'invoice') {
    const { invoice } = item
    const asset = assets.find(invoice.rawAssetId)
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
        onPress={() =>
          router.push({
            pathname: '/lightning/invoice/[paymentHash]',
            params: { paymentHash: invoice.paymentHash },
          })
        }
      />
    )
  }

  const { detail } = item
  const asset = assets.find(detail.rawAssetId)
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
      onPress={() =>
        router.push({
          pathname: '/lightning/payment/[paymentHash]',
          params: { paymentHash: detail.paymentHash },
        })
      }
    />
  )
}
