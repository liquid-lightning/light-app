import type { LightningInvoice } from '@repo/wallet-core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { invoiceFromActivity, lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { InvoiceSummary } from '@/app-screens/app/screens/Home/components/InvoiceSummary'
import { RecordFallback } from '@/app-screens/app/screens/Home/screens/Lightning/components/RecordFallback'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { MoneyHeadSkeleton } from '@/common/MoneyHead'
import { useActivityDates } from '@/common/use-activity-dates'
import UiAccordionSection from '@/ui/UiAccordion/section'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/**
 * One invoice this account created: light-app's invoice detail
 * (`SheetHost.kt:1738-1775`). While unpaid it shows its QR code and is read
 * again every few seconds until it is paid or expires.
 */
export default function LightningInvoicePage() {
  const { t } = useTranslation()
  const { paymentHash } = useLocalSearchParams<'/lightning/[chainId]/invoice/[paymentHash]'>()
  const { scope } = useLightningRouteChain()
  const client = useQueryClient()
  const invoice = useQuery({
    ...lightningQueries.invoice(scope, paymentHash),
    // The row it was opened from: the page is whole at once, and the row's mark has where to land.
    initialData: () => invoiceFromActivity(client, scope, paymentHash),
    initialDataUpdatedAt: 0,
  })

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

/** The invoice's page while it loads: its head, its facts and the folded details. */
function InvoiceSkeleton() {
  return (
    <>
      <MoneyHeadSkeleton hasStatus />
      <UiSkeleton.List rows={2} hasSeparators />
      <UiSkeleton.Line className='w-20' />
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
  const asset = useLightningAssets(scope).find(invoice.assetId)
  const dates = useActivityDates()

  return (
    <UiPage onRefresh={refetch}>
      <InvoiceSummary invoice={invoice} asset={asset} />

      <UiAccordionSection>
        <UiAccordionSection.Trigger title={t('Details')} />
        <UiAccordionSection.Content>
          <DetailList>
            {asset && <DetailRow label={t('Asset')} value={asset.symbol} />}
            <DetailRow label={t('Label')} value={invoice.label} />
            {invoice.createdAt !== null && (
              <DetailRow label={t('Created')} value={dates.date(invoice.createdAt)} />
            )}
            <CopyFactRow
              label={t('Payment hash')}
              value={invoice.paymentHash}
              copiedMessage={t('Payment hash copied')}
            />
            {invoice.preimage !== null && (
              <CopyFactRow
                label={t('Preimage')}
                value={invoice.preimage}
                copiedMessage={t('Preimage copied')}
              />
            )}
            {/* The QR code's buttons pass an unpaid invoice on; afterwards it stays copyable. */}
            {invoice.status !== 'unpaid' && (
              <CopyFactRow
                label={t('Invoice')}
                value={invoice.shareText}
                copiedMessage={t('Invoice copied')}
              />
            )}
          </DetailList>
        </UiAccordionSection.Content>
      </UiAccordionSection>
    </UiPage>
  )
}
