import type { LightningInvoice } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Stack, useLocalSearchParams } from 'expo-router'
import { ListGroup, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { InvoiceQr } from '@/app-screens/app/screens/Home/components/InvoiceQr'
import { InvoiceStatusChip } from '@/app-screens/app/screens/Home/components/LightningRecordStatusChips'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { UNKNOWN_AMOUNT, useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { RecordFallback } from '@/app-screens/app/screens/Home/screens/Lightning/components/RecordFallback'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

/**
 * One invoice this account created: light-app's invoice detail
 * (`SheetHost.kt:1738-1775`). While unpaid it shows its QR code and is read
 * again every few seconds until it is paid or expires.
 */
export default function LightningInvoicePage() {
  const { t } = useTranslation()
  const { paymentHash } = useLocalSearchParams<'/lightning/[chainId]/invoice/[paymentHash]'>()
  const { scope } = useLightningRouteChain()
  const invoice = useQuery(lightningQueries.invoice(scope, paymentHash))

  return (
    <>
      <Stack.Screen options={{ title: t('Invoice') }} />
      {(() => {
        if (invoice.data) return <InvoiceView invoice={invoice.data} refetch={invoice.refetch} />

        return (
          <RecordFallback
            error={invoice.error}
            loadingLabel={t('Loading the invoice')}
            skeleton={<InvoiceSkeleton />}
            failedTitle={t("Couldn't load the invoice")}
            notFoundDescription={t("Your node doesn't know this invoice.")}
            onRetry={() => void invoice.refetch()}
          />
        )
      })()}
    </>
  )
}

/** The invoice's page while it loads: its headline, its details and its payment hash. */
function InvoiceSkeleton() {
  return (
    <>
      <SkeletonGroup.Item className='h-8 w-40 self-center rounded-lg' />
      <UiSkeleton.List rows={6} />
      <UiSkeleton.List rows={1} hasDescription suffixLines={0} />
    </>
  )
}

type ViewProps = {
  invoice: LightningInvoice
  refetch: () => Promise<unknown>
}

function InvoiceView({ invoice, refetch }: ViewProps) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const asset = assets.find(invoice.assetId)
  const isUnpaid = invoice.status === 'unpaid'
  const description = invoice.description?.trim()
  const expires = invoice.expiresAt === null ? null : dates.date(invoice.expiresAt)

  const headline = (() => {
    if (invoice.amount === null) return t('Any amount')

    return asset ? format(invoice.amount, asset) : UNKNOWN_AMOUNT
  })()

  return (
    <UiPage isKeyboardAware onRefresh={refetch}>
      <View className='items-center gap-1'>
        <UiText variant='headline-small' className='text-center' numberOfLines={1}>
          {headline}
        </UiText>
        {isUnpaid && expires !== null && (
          <UiText variant='body-small' className='text-muted text-center'>
            {t('Expires {{date}}', { date: expires })}
          </UiText>
        )}
      </View>

      {isUnpaid && <InvoiceQr invoice={invoice} />}

      <ListGroup>
        <DetailRow label={t('Status')}>
          <InvoiceStatusChip status={invoice.status} />
        </DetailRow>
        {asset && <DetailRow label={t('Asset')} value={asset.symbol} />}
        <DetailRow label={t('Description')} value={description || '—'} />
        <DetailRow label={t('Label')} value={invoice.label} />
        {invoice.createdAt !== null && (
          <DetailRow label={t('Created')} value={dates.date(invoice.createdAt)} />
        )}
        <DetailRow label={t('Expires')} value={expires ?? '—'} />
        {invoice.paidAt !== null && (
          <DetailRow label={t('Paid at')} value={dates.date(invoice.paidAt)} />
        )}
        {invoice.received !== null && (
          <DetailRow
            label={t('Received')}
            value={asset ? format(invoice.received, asset, { full: true }) : UNKNOWN_AMOUNT}
          />
        )}
      </ListGroup>

      <CopyCard
        label={t('Payment hash')}
        value={invoice.paymentHash}
        copiedMessage={t('Payment hash copied')}
      />
      {invoice.preimage !== null && (
        <CopyCard
          label={t('Preimage')}
          value={invoice.preimage}
          copiedMessage={t('Preimage copied')}
        />
      )}
      {/* The QR code's buttons pass an unpaid invoice on; afterwards it stays copyable. */}
      {!isUnpaid && (
        <CopyCard
          label={t('Invoice')}
          value={invoice.shareText}
          copiedMessage={t('Invoice copied')}
        />
      )}
    </UiPage>
  )
}
