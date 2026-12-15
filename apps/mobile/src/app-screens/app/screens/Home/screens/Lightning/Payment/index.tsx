import { isLightningError, type LightningPaymentDetail, type PayInput } from '@repo/wallet-core'
import { useMutationState, useQuery } from '@tanstack/react-query'
import { Stack, useLocalSearchParams } from 'expo-router'
import { Alert, ListGroup, SkeletonGroup, Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningKeys, lightningQueries } from '@/api/modules/lightning'
import {
  SheetCopyCard,
  SheetDetailRow,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { PaymentStatusChip } from '@/app-screens/app/screens/Home/lightning/components/LightningRecordStatus'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import {
  UNKNOWN_AMOUNT,
  useMsatFormat,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { RecordFallback } from '@/app-screens/app/screens/Home/screens/Lightning/components/RecordFallback'
import {
  RegionFailed,
  RegionLoading,
  SkeletonList,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { UiText } from '@/ui/UiText'

/**
 * One Lightning payment: light-app's payment detail and tracker
 * (`SheetHost.kt:1776-1865`). A payment in flight is read again every few
 * seconds until the node reports its outcome; it is never shown as failed
 * before that.
 */
export default function LightningPayment() {
  const { t } = useTranslation()
  const { paymentHash } = useLocalSearchParams<'/lightning/payment/[paymentHash]'>()
  const { scope } = useHome()
  const payment = useQuery(lightningQueries.payment(scope, paymentHash))
  const errorMessage = useLightningErrorMessage()
  // The Pay that opened this page: the core records the payment only once the
  // node runs, so until then the tracker follows the call itself.
  const pay = useMutationState({
    filters: { mutationKey: [...lightningKeys.mutations(), 'pay'] },
    select: mutation => mutation.state,
  })
    .filter(state => {
      const { request } = state.variables as PayInput

      return 'paymentHash' in request && request.paymentHash === paymentHash
    })
    .at(-1)
  const isUnrecorded = payment.data === undefined && isLightningError(payment.error, 'not-found')

  return (
    <>
      <Stack.Screen options={{ title: t('Payment') }} />
      {(() => {
        if (payment.data) return <PaymentView payment={payment.data} refetch={payment.refetch} />

        // A settled pay the core hasn't recorded yet: its refetch is still on the way.
        const isSettling = pay?.status === 'success' && isUnrecorded && payment.isFetching
        if (isSettling || (pay?.status === 'pending' && (payment.isPending || isUnrecorded))) {
          return (
            <PageFrame>
              <RegionLoading label={t('Routing…')}>
                <PaymentSkeleton />
              </RegionLoading>
            </PageFrame>
          )
        }

        if (pay?.status === 'error' && (payment.isPending || isUnrecorded)) {
          return (
            <PageFrame>
              <RegionFailed
                title={t("Couldn't pay")}
                description={errorMessage.ofError(pay.error, t('Try again in a moment.'))}
              />
            </PageFrame>
          )
        }

        return (
          <RecordFallback
            error={payment.error}
            loadingLabel={t('Loading the payment')}
            skeleton={<PaymentSkeleton />}
            failedTitle={t("Couldn't load the payment")}
            notFoundDescription={t("Your node doesn't know this payment.")}
            onRetry={() => void payment.refetch()}
          />
        )
      })()}
    </>
  )
}

/** The payment's page while it loads: its headline, its details and its identifiers. */
function PaymentSkeleton() {
  return (
    <>
      <SkeletonGroup.Item className='h-8 w-40 self-center rounded-lg' />
      <SkeletonList rows={6} />
      <SkeletonList rows={1} hasDescription suffixLines={0} />
      <SkeletonList rows={1} hasDescription suffixLines={0} />
    </>
  )
}

type ViewProps = {
  payment: LightningPaymentDetail
  refetch: () => Promise<unknown>
}

function PaymentView({ payment, refetch }: ViewProps) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const asset = assets.find(payment.rawAssetId)
  const swapAsset = payment.swap ? assets.find(payment.swap.fromRawAssetId) : undefined
  const isPending = payment.status === 'pending'
  const description = payment.description?.trim()
  const invoice = payment.bolt11 ?? payment.bolt12

  const headline = (() => {
    if (asset && payment.amount !== null) return format(payment.amount, asset, { sign: 'out' })

    // light-app's tracker names the state when the amount is not known yet.
    // "Routing…" while this phone's pay call runs (light-app's PAYING).
    const states = {
      pending: payment.routing ? t('Routing…') : t('Pending — still in flight'),
      complete: t('Paid'),
      failed: t('Failed'),
    }

    return states[payment.status]
  })()

  return (
    <PageFrame onRefresh={refetch}>
      <View className='items-center gap-2'>
        {payment.routing && <Spinner accessibilityLabel={t('Routing…')} />}
        <UiText variant='headline-small' className='text-center' numberOfLines={1}>
          {headline}
        </UiText>
        {/* With the amount as the headline, the routing state shows here. */}
        {payment.routing && asset && payment.amount !== null && (
          <UiText variant='body-small' className='text-muted text-center'>
            {t('Routing…')}
          </UiText>
        )}
      </View>

      {isPending && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {t('Payment runs in the background — keep using the app while it routes.')}
            </Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      <ListGroup>
        <SheetDetailRow label={t('Status')}>
          <PaymentStatusChip status={payment.status} />
        </SheetDetailRow>
        <SheetDetailRow label={t('Description')} value={description || '—'} />
        {asset && <SheetDetailRow label={t('Asset')} value={asset.symbol} />}
        <SheetDetailRow
          label={t('Fee')}
          value={asset ? format(payment.fee, asset, { full: true }) : UNKNOWN_AMOUNT}
        />
        {payment.swap && (
          <>
            <SheetDetailRow label={t('Paid with')} value={swapAsset?.symbol ?? '—'} />
            <SheetDetailRow
              label={t('Spent')}
              value={swapAsset ? format(payment.swap.spent, swapAsset) : UNKNOWN_AMOUNT}
            />
          </>
        )}
        <SheetDetailRow label={t('Created')} value={dates.date(payment.createdAt)} />
        {payment.completedAt !== null && (
          <SheetDetailRow label={t('Completed')} value={dates.date(payment.completedAt)} />
        )}
        {payment.parts !== null && (
          <SheetDetailRow label={t('Parts')} value={String(payment.parts)} />
        )}
      </ListGroup>

      {payment.destination !== null && (
        <SheetCopyCard
          label={t('Destination')}
          value={payment.destination}
          copiedMessage={t('Destination copied')}
        />
      )}
      <SheetCopyCard
        label={t('Payment hash')}
        value={payment.paymentHash}
        copiedMessage={t('Payment hash copied')}
      />
      {payment.preimage !== null && (
        <SheetCopyCard
          label={t('Preimage')}
          value={payment.preimage}
          copiedMessage={t('Preimage copied')}
        />
      )}
      {invoice !== null && (
        <SheetCopyCard label={t('Invoice')} value={invoice} copiedMessage={t('Invoice copied')} />
      )}
    </PageFrame>
  )
}
