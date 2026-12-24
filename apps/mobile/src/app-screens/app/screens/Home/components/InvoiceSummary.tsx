import type { LightningInvoice, Msat } from '@repo/wallet-core'
import { ClockIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { InvoiceStatusChip } from '@/app-screens/app/components/LightningRecordStatusChips'
import { invoiceTransitionTag, PAID_INVOICE_MARK } from '@/app-screens/app/screens/Home/entry-mark'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyMark } from '@/common/MoneyHead'
import { useActivityDates } from '@/common/use-activity-dates'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

import { InvoiceQr } from './InvoiceQr'

type Props = {
  invoice: LightningInvoice
  /** Undefined for an asset the node does not name: the amount is then left out. */
  asset: LightningDisplayAsset | undefined
}

/** An invoice this account created: its QR code while it waits to be paid, then how it ended. */
export function InvoiceSummary({ invoice, asset }: Props) {
  const { t } = useTranslation()
  const { format, unitLabel } = useMsatFormat()
  const dates = useActivityDates()
  const description = invoice.description?.trim() ?? ''

  // Its own amount to pass on or check, not a balance: never masked.
  const amountOf = (msat: Msat | null) =>
    msat === null || !asset
      ? undefined
      : { value: format(msat, asset, { bare: true, hideable: false }), unit: unitLabel(asset) }

  const head = (() => {
    switch (invoice.status) {
      case 'unpaid':
        return (
          <MoneyHead
            mark={
              <UiLucideIcon as={ZapIcon} size={24} className='text-accent' fill='currentColor' />
            }
            label={
              invoice.amount === null
                ? t('Lightning invoice for any amount')
                : t('Lightning invoice')
            }
            amount={amountOf(invoice.amount)}
          />
        )
      case 'paid':
        return (
          <MoneyHead
            mark={
              <MoneyMark
                {...PAID_INVOICE_MARK.head}
                transition={{
                  tag: invoiceTransitionTag(invoice.paymentHash),
                  rowIcon: PAID_INVOICE_MARK.row,
                }}
              />
            }
            label={t('Received')}
            amount={amountOf(invoice.received ?? invoice.amount)}
          >
            <InvoiceStatusChip status='paid' />
          </MoneyHead>
        )
      case 'expired':
        return (
          <MoneyHead
            mark={<MoneyMark icon={ClockIcon} tone='muted' />}
            label={t('Lightning invoice')}
            amount={amountOf(invoice.amount)}
            description={t('This invoice can no longer be paid. Create a new one.')}
          >
            <InvoiceStatusChip status='expired' />
          </MoneyHead>
        )
    }
  })()

  return (
    <>
      {head}
      {invoice.status === 'unpaid' && <InvoiceQr invoice={invoice} />}
      <DetailList>
        {description !== '' && <DetailRow label={t('Description')} value={description} />}
        {invoice.status !== 'paid' && invoice.expiresAt !== null && (
          <DetailRow
            label={invoice.status === 'expired' ? t('Expired') : t('Expires')}
            value={dates.date(invoice.expiresAt)}
          />
        )}
        {invoice.status === 'paid' && <DetailRow label={t('Network')} value={t('Lightning')} />}
        {invoice.paidAt !== null && (
          <DetailRow label={t('Paid at')} value={dates.date(invoice.paidAt)} />
        )}
      </DetailList>
    </>
  )
}
