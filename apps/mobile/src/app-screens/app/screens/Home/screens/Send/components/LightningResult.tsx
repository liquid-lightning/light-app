import { router } from 'expo-router'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection } from '@/api/modules/wallet'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import {
  SheetCopyCard,
  SheetDetailRow,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { UiText } from '@/ui/UiText'

import type { PaidRequest } from './LightningReview'

type Props = { paid: PaidRequest }

/** How a Lightning payment ended, with the way to its tracker on the payment page. */
export function LightningResult({ paid: { result, amount, asset } }: Props) {
  const { t } = useTranslation()
  const { scope } = useWalletSelection()
  const { native } = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()

  const openPayment = () =>
    router.push({
      pathname: '/lightning/payment/[paymentHash]',
      params: { paymentHash: result.paymentHash },
    })

  return (
    <PageFrame
      footer={
        <>
          <Button variant='secondary' onPress={openPayment}>
            {t('View payment')}
          </Button>
          <Button onPress={() => router.dismissTo('/')}>{t('Done')}</Button>
        </>
      }
    >
      <View className='gap-1'>
        <UiText variant='headline-small'>
          {(() => {
            switch (result.status) {
              case 'complete':
                return t('Paid')
              case 'pending':
                return t('Pending — still in flight')
              case 'failed':
                return t('Failed')
            }
          })()}
        </UiText>
        {amount !== null && (
          <UiText variant='body-medium' className='text-muted'>
            {format(amount, asset)}
          </UiText>
        )}
      </View>

      {result.status === 'pending' && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {t('Payment runs in the background — keep using the app while it routes.')}
            </Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      {result.status === 'failed' && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {errorMessage.ofCode(result.code, t("The payment didn't go through."))}
            </Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      {result.status === 'complete' && native && (
        <ListGroup>
          <SheetDetailRow label={t('Fee')} value={format(result.fee, native, { full: true })} />
        </ListGroup>
      )}

      {result.status === 'complete' && (
        <SheetCopyCard
          label={t('Preimage')}
          value={result.preimage}
          copiedMessage={t('Preimage copied')}
        />
      )}
    </PageFrame>
  )
}
