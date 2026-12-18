import type {
  LightningActivityItem,
  LightningBolt12Payment,
  LightningNodeActivity,
  LightningScope,
} from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { HourglassIcon, LinkIcon, ZapIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clearUnresolvedPayment, refreshLightningData } from '@/api/modules/lightning'
import { DangerConfirmDialog } from '@/app-screens/app/components/DangerConfirmDialog'
import { PaymentStatusChip } from '@/app-screens/app/components/LightningRecordStatusChips'
import { useSignedMsat } from '@/app-screens/app/hooks/use-signed-msat'
import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { useActivityDates } from '@/common/use-activity-dates'
import { shortId } from '@/helpers/formatters'

type Props = {
  item: LightningActivityItem
  scope: LightningScope
}

/**
 * A Lightning payment, paid invoice, live BOLT12 payment or node transaction, as
 * light-app lists them (`InvoicesTab.kt:240-310`, `MainTab.kt:120-190`): the
 * description when it has one, a payment in flight as "Payment pending".
 * Pressing it opens its page.
 */
export function LightningRow({ item, scope }: Props) {
  const { t } = useTranslation()
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const when = t('Lightning · {{when}}', { when: dates.time(item.at) })

  if (item.kind === 'bolt12-payment') return <Bolt12Row payment={item.payment} scope={scope} />

  if (item.kind === 'node-transaction') {
    return <NodeTransactionRow activity={item.activity} at={item.at} scope={scope} />
  }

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

/**
 * A BOLT12 payment the node does not list yet, as light-app's live payment row
 * (`InvoicesTab.kt:280-310`): routing while its pay call runs, pending once the
 * outcome is unknown, never failed. An unknown one can be cleared, so the
 * request can be paid again.
 */
function Bolt12Row({ payment, scope }: { payment: LightningBolt12Payment; scope: LightningScope }) {
  const { t } = useTranslation()
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const [isClearOpen, setIsClearOpen] = useState(false)
  const asset = assets.find(payment.assetId)
  const isRouting = payment.status === 'routing'

  const row = {
    icon: HourglassIcon,
    title: isRouting ? t('Routing payment…') : t('Payment pending'),
    description: payment.description?.trim() || shortId(payment.request, 8),
    amount:
      asset && payment.amount !== null
        ? format(payment.amount, asset, { hideable: false, sign: 'out' })
        : undefined,
    badge: (() => {
      if (!isRouting) return <PaymentStatusChip status='pending' />

      return (
        <Chip size='sm' variant='soft' color='warning'>
          {t('Paying')}
        </Chip>
      )
    })(),
  }

  if (isRouting) return <ActivityRow {...row} />

  const clear = () => {
    clearUnresolvedPayment(scope, payment.request)
    setIsClearOpen(false)
    void refreshLightningData(scope)
  }

  return (
    <>
      <ActivityRow {...row} onPress={() => setIsClearOpen(true)} />
      <DangerConfirmDialog
        isOpen={isClearOpen}
        onOpenChange={setIsClearOpen}
        title={t('Clear this payment?')}
        description={t(
          'Its outcome is unknown: it may have gone through. Clearing it lets you pay this request again, which may pay it twice.',
        )}
        cancelLabel={t('Back')}
        confirmLabel={t('Clear')}
        onConfirm={clear}
      />
    </>
  )
}

/**
 * A transaction of the node's own wallets, as light-app's recent activity
 * (`MainTab.kt:150-190`): a fee balance top-up as a move between the node's own
 * wallets, else what it received or sent. Pressing it opens it in the node's history.
 */
function NodeTransactionRow({
  activity,
  at,
  scope,
}: {
  activity: LightningNodeActivity
  at: number
  scope: LightningScope
}) {
  const { t } = useTranslation()
  const { assetOf } = useLightningAssets(scope)
  const signed = useSignedMsat()
  const dates = useActivityDates()
  const { transaction, kind, amount } = activity
  const asset = assetOf(activity.assetId)
  const isTopUp = kind === 'fee-top-up'

  const title = (() => {
    if (isTopUp) return t('Fee balance top-up')

    return amount.startsWith('-')
      ? t('Sent {{symbol}}', { symbol: asset.symbol })
      : t('Received {{symbol}}', { symbol: asset.symbol })
  })()

  return (
    <ActivityRow
      icon={LinkIcon}
      title={title}
      description={
        transaction.blockHeight === null
          ? t('Node on-chain · Confirming…')
          : t('Node on-chain · {{when}}', { when: dates.time(at) })
      }
      amount={signed({ amount, transfer: isTopUp }, asset, { hideable: false })}
      href={{
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
        params: {
          accountGroupId: scope.accountGroupId,
          chainId: scope.chainId,
          txid: transaction.txid,
        },
      }}
    />
  )
}
