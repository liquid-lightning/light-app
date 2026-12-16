import type { LightningInvoice } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { InvoiceStatusChip } from '@/app-screens/app/screens/Home/components/LightningRecordStatusChips'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import {
  type MsatDisplayAsset,
  useMsatFormat,
} from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

/** The invoices this node created, every status, newest first (light-app Invoices › Created). */
export default function Invoices() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Invoices')}>
      <InvoicesView />
    </LightningScreen>
  )
}

function InvoicesView() {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const invoices = useQuery(lightningQueries.invoices(scope))
  const { providerAssets, assetOf } = useLightningAssets(scope)

  const refresh = () => Promise.all([invoices.refetch(), providerAssets.refetch()])

  return (
    <UiPage isKeyboardAware onRefresh={refresh}>
      {(() => {
        if (
          (!invoices.data && invoices.isError) ||
          (!providerAssets.data && providerAssets.isError)
        ) {
          return (
            <UiEmptyError
              title={t("Couldn't load the invoices")}
              description={t('Something went wrong while reading the node. Try again.')}
              onRetry={() => void refresh()}
            />
          )
        }
        if (!invoices.data || !providerAssets.data) {
          return (
            <UiSkeleton label={t('Loading the invoices')}>
              <UiSkeleton.List rows={6} hasDescription suffixLines={2} hasSeparators />
            </UiSkeleton>
          )
        }
        if (!invoices.data.length) return <UiEmptyNoData title={t('No invoices created yet.')} />

        return (
          <ListGroup>
            {invoices.data.map((invoice, index) => (
              <Fragment key={invoice.paymentHash}>
                {index > 0 && <Separator />}
                <InvoiceRow invoice={invoice} asset={assetOf(invoice.assetId)} />
              </Fragment>
            ))}
          </ListGroup>
        )
      })()}
    </UiPage>
  )
}

function InvoiceRow({ invoice, asset }: { invoice: LightningInvoice; asset: MsatDisplayAsset }) {
  const { chain } = useLightningRouteChain()
  const { t } = useTranslation()
  const msat = useMsatFormat()
  const dates = useActivityDates()

  // light-app: when it was paid, else when it expires.
  const when = (() => {
    if (invoice.status === 'paid' && invoice.paidAt !== null) {
      return t('Paid {{date}}', { date: dates.date(invoice.paidAt) })
    }
    if (invoice.expiresAt === null) return null
    if (invoice.status === 'expired') {
      return t('Expired {{date}}', { date: dates.date(invoice.expiresAt) })
    }

    return t('Expires {{date}}', { date: dates.date(invoice.expiresAt) })
  })()

  return (
    <Link
      href={{
        pathname: '/lightning/[chainId]/invoice/[paymentHash]',
        params: { chainId: chain.id, paymentHash: invoice.paymentHash },
      }}
      asChild
    >
      <UiListGroupPressableItem>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>
            {invoice.description || invoice.label}
          </ListGroup.ItemTitle>
          {when !== null && (
            <ListGroup.ItemDescription numberOfLines={1}>{when}</ListGroup.ItemDescription>
          )}
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix>
          <View className='items-end gap-1'>
            <UiText variant='body-medium'>
              {invoice.amount === null ? t('Any amount') : msat.format(invoice.amount, asset)}
            </UiText>
            <InvoiceStatusChip status={invoice.status} />
          </View>
        </ListGroup.ItemSuffix>
      </UiListGroupPressableItem>
    </Link>
  )
}
