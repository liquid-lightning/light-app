import type {
  LightningActivityItem,
  LightningBolt12Payment,
  LightningNodeActivity,
  LightningOperation,
  LightningScope,
} from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { HourglassIcon, LinkIcon, ZapIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clearUnresolvedPayment, refreshLightningData } from '@/api/modules/lightning'
import { useWalletSelection } from '@/api/modules/wallet'
import { PaymentStatusChip } from '@/app-screens/app/components/LightningRecordStatusChips'
import { NodeTransactionSheet } from '@/app-screens/app/components/NodeTransactionSheet'
import { useNodeTransactionTitle } from '@/app-screens/app/hooks/use-node-transaction-title'
import { useSignedMsat } from '@/app-screens/app/hooks/use-signed-msat'
import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { ChannelStateChip } from '@/app-screens/app/screens/Home/components/ChannelStateChip'
import {
  invoiceTransitionTag,
  PAID_INVOICE_MARK,
  PAYMENT_MARKS,
  paymentTransitionTag,
} from '@/app-screens/app/screens/Home/entry-mark'
import { useOperationText } from '@/app-screens/app/screens/Home/hooks/use-operation-text'
import { DangerConfirmSheet } from '@/common/DangerConfirmSheet'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { useActivityDates } from '@/common/use-activity-dates'
import { shortId } from '@/helpers/formatters'

type Props = {
  item: LightningActivityItem
  scope: LightningScope
}

/**
 * A Lightning payment, paid invoice, live BOLT12 payment, node transaction, or a
 * channel's opening or closing, as light-app lists them (`InvoicesTab.kt:240-310`, `MainTab.kt:120-190`): the
 * description when it has one; a payment in flight says so in its chip.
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

  if (item.kind === 'operation') {
    return <OperationRow operation={item.operation} at={item.at} scope={scope} />
  }

  if (item.kind === 'invoice') {
    const { invoice } = item
    const asset = assets.find(invoice.assetId)
    const received = invoice.received ?? invoice.amount

    return (
      <ActivityRow
        icon={PAID_INVOICE_MARK.row}
        markTransition={{
          tag: invoiceTransitionTag(invoice.paymentHash),
          head: PAID_INVOICE_MARK.head,
        }}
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
  const mark = PAYMENT_MARKS[detail.status]
  const description = detail.description?.trim()

  return (
    <ActivityRow
      icon={mark.row}
      markTransition={{ tag: paymentTransitionTag(detail.paymentHash), head: mark.head }}
      title={description || t('Sent')}
      description={when}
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

  // Its chip says it is on its way; the title names what it pays.
  const row = {
    icon: HourglassIcon,
    title: payment.description?.trim() || shortId(payment.request, 8),
    description: t('Lightning'),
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
      <DangerConfirmSheet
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
 * wallets, else what it received or sent. Pressing it opens its details in a sheet.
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
  const titleOf = useNodeTransactionTitle()
  const [isOpen, setIsOpen] = useState(false)
  const chain = useWalletSelection().chains.find(({ id }) => id === scope.chainId)
  const { transaction, kind, amount } = activity
  const asset = assetOf(activity.assetId)

  return (
    <>
      <ActivityRow
        icon={LinkIcon}
        title={titleOf({ kind, amount, symbol: asset.symbol })}
        description={
          transaction.blockHeight === null
            ? t('Node on-chain · Confirming…')
            : t('Node on-chain · {{when}}', { when: dates.time(at) })
        }
        amount={signed({ amount, transfer: kind === 'fee-top-up' }, asset)}
        onPress={() => setIsOpen(true)}
      />
      {chain && (
        <NodeTransactionSheet
          isOpen={isOpen}
          onOpenChange={setIsOpen}
          scopedChain={{ chain, scope }}
          txid={transaction.txid}
        />
      )}
    </>
  )
}

/**
 * A channel's opening or closing as one row, in place of the transactions it took. Pressing it
 * opens the channel's page, which tells its steps.
 */
function OperationRow({
  operation,
  at,
  scope,
}: {
  operation: LightningOperation
  at: number
  scope: LightningScope
}) {
  const { t } = useTranslation()
  const { assetOf } = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const dates = useActivityDates()
  const text = useOperationText()
  const { kind, status, steps } = operation
  const isClosing = kind === 'close-channel'
  const failed = steps.find(step => step.status === 'failed')

  const title = (() => {
    if (failed) return text.failure(failed.kind)
    if (isClosing) return status === 'done' ? t('Closed a channel') : t('Closing a channel')

    return status === 'done' ? t('Opened a channel') : t('Opening a channel')
  })()

  const how = (() => {
    if (!isClosing) return t('{{count}} step', { count: steps.length })

    return steps.some(step => step.kind === 'withdraw') ? t('Back to wallet') : t('To your node')
  })()

  return (
    <ActivityRow
      icon={status === 'running' ? HourglassIcon : ZapIcon}
      title={title}
      description={t('{{how}} · {{when}}', { how, when: dates.time(at) })}
      amount={format(operation.amount, assetOf(operation.assetId), { hideable: false })}
      badge={status !== 'done' && <ChannelStateChip channel={null} operation={operation} />}
      href={{
        pathname: '/lightning/[chainId]/channel/[channelId]',
        params: { chainId: scope.chainId, channelId: operation.id },
      }}
    />
  )
}
