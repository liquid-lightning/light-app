import type { LightningInvoice, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { InvoiceQr } from '@/app-screens/app/screens/Home/components/InvoiceQr'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { DetailRow } from '@/common/DetailRow'

type Props = {
  scope: LightningScope
  /** As created; the query follows it until it is paid or expires. */
  created: LightningInvoice
  asset: LightningDisplayAsset
  onNew: () => void
}

/** A created invoice: its QR while it waits to be paid, then how it ended. */
export function CreatedInvoice({ scope, created, asset, onNew }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const dates = useActivityDates()
  // Polled while unpaid; the creation put the first reading in the cache.
  const invoice = useQuery(lightningQueries.invoice(scope, created.paymentHash)).data ?? created

  return (
    <View className='gap-4'>
      {(() => {
        switch (invoice.status) {
          case 'unpaid':
            return (
              <>
                <InvoiceQr invoice={invoice} />
                <ListGroup>
                  <DetailRow
                    label={t('Amount')}
                    value={
                      invoice.amount === null ? t('Any amount') : format(invoice.amount, asset)
                    }
                  />
                  {invoice.expiresAt !== null && (
                    <DetailRow label={t('Expires')} value={dates.date(invoice.expiresAt)} />
                  )}
                </ListGroup>
              </>
            )
          case 'paid':
            return (
              <Alert status='success'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{t('Paid')}</Alert.Title>
                  <Alert.Description>
                    {t('Received {{amount}}', {
                      amount: format(invoice.received ?? invoice.amount, asset),
                    })}
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            )
          case 'expired':
            return (
              <Alert status='warning'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{t('Expired')}</Alert.Title>
                  <Alert.Description>
                    {t('This invoice can no longer be paid. Create a new one.')}
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            )
        }
      })()}

      <View className='flex-row gap-3'>
        <Link
          href={{
            pathname: '/lightning/[chainId]/invoice/[paymentHash]',
            params: { chainId: scope.chainId, paymentHash: invoice.paymentHash },
          }}
          asChild
        >
          <Button variant='secondary' className='flex-1'>
            {t('View invoice')}
          </Button>
        </Link>
        <Button variant='secondary' className='flex-1' onPress={onNew}>
          {t('New invoice')}
        </Button>
      </View>
    </View>
  )
}
