import type { LightningInvoiceStatus, LightningPaymentStatus } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

type ChipColor = ComponentProps<typeof Chip>['color']

// light-app's status colours (`Components.kt:397`): paid and complete green,
// in flight and unpaid orange, failed and expired red.
const PAYMENT_COLORS = {
  pending: 'warning',
  complete: 'success',
  failed: 'danger',
} satisfies Record<LightningPaymentStatus, ChipColor>

const INVOICE_COLORS = {
  unpaid: 'warning',
  paid: 'success',
  expired: 'danger',
} satisfies Record<LightningInvoiceStatus, ChipColor>

/** Where a Lightning payment stands; a payment of unknown outcome is pending, never failed. */
export function PaymentStatusChip({ status }: { status: LightningPaymentStatus }) {
  const { t } = useTranslation()

  const labels = {
    pending: t('Pending'),
    complete: t('Paid'),
    failed: t('Failed'),
  } satisfies Record<LightningPaymentStatus, string>

  return (
    <Chip size='sm' variant='soft' color={PAYMENT_COLORS[status]}>
      {labels[status]}
    </Chip>
  )
}

/** Where a created Lightning invoice stands. */
export function InvoiceStatusChip({ status }: { status: LightningInvoiceStatus }) {
  const { t } = useTranslation()

  const labels = {
    unpaid: t('Unpaid'),
    paid: t('Paid'),
    expired: t('Expired'),
  } satisfies Record<LightningInvoiceStatus, string>

  return (
    <Chip size='sm' variant='soft' color={INVOICE_COLORS[status]}>
      {labels[status]}
    </Chip>
  )
}
