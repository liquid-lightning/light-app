import { Link, router } from 'expo-router'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import type { PaidRequest } from './LightningReview'

type Props = {
  paid: PaidRequest
  /** The network the payment went out on, with the account. */
  lightningChain: ScopedChain
}

/** How a Lightning payment ended, with the way to its tracker on the payment page. */
export function LightningResult({ paid: { result, amount, asset }, lightningChain }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = lightningChain
  const { native } = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()

  return (
    <UiPage
      isKeyboardAware
      footer={
        <>
          <Link
            href={{
              pathname: '/lightning/[chainId]/payment/[paymentHash]',
              params: { chainId: chain.id, paymentHash: result.paymentHash },
            }}
            asChild
          >
            <Button variant='secondary'>{t('View payment')}</Button>
          </Link>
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
          <DetailRow label={t('Fee')} value={format(result.fee, native, { full: true })} />
        </ListGroup>
      )}

      {result.status === 'complete' && (
        <CopyCard
          label={t('Preimage')}
          value={result.preimage}
          copiedMessage={t('Preimage copied')}
        />
      )}
    </UiPage>
  )
}
