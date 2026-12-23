import type { LightningInvoice, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { InvoiceSummary } from '@/app-screens/app/screens/Home/components/InvoiceSummary'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiPage } from '@/ui/UiPage'

type Props = {
  scope: LightningScope
  created: LightningInvoice
  asset: LightningDisplayAsset
  /** Starts another invoice. */
  onNew: () => void
}

/** The invoice just created, followed until it is paid or expires, and what to do then. */
export function CreatedInvoice({ scope, created, asset, onNew }: Props) {
  const { t } = useTranslation()
  // Polled while unpaid; the creation put the first reading in the cache.
  const invoice = useQuery(lightningQueries.invoice(scope, created.paymentHash)).data ?? created
  const summary = <InvoiceSummary invoice={invoice} asset={asset} />

  switch (invoice.status) {
    case 'unpaid':
      return <UiPage>{summary}</UiPage>
    case 'paid':
      return (
        <ActionPage
          actions={
            <Button variant='tertiary' size='lg' onPress={() => router.dismissTo('/')}>
              {t('Done')}
            </Button>
          }
        >
          {summary}
        </ActionPage>
      )
    case 'expired':
      return (
        <ActionPage
          actions={
            <Button size='lg' onPress={onNew}>
              {t('New invoice')}
            </Button>
          }
        >
          {summary}
        </ActionPage>
      )
  }
}
