import {
  isLightningError,
  isLightningOutcomeUnknown,
  type LightningPaymentDetail,
  type PayableRequest,
  type PayInput,
} from '@repo/wallet-core'
import { useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, router, Stack, useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native'
import { XIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { lightningKeys, lightningQueries, paymentFromActivity } from '@/api/modules/lightning'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { PaymentStatusChip } from '@/app-screens/app/components/LightningRecordStatusChips'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { PAYMENT_MARKS, paymentTransitionTag } from '@/app-screens/app/screens/Home/entry-mark'
import { RecordFallback } from '@/app-screens/app/screens/Home/screens/Lightning/components/RecordFallback'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { UNKNOWN_AMOUNT, useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyHeadSkeleton, MoneyMark } from '@/common/MoneyHead'
import { useActivityDates } from '@/common/use-activity-dates'
import UiAccordionSection from '@/ui/UiAccordion/section'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/**
 * One Lightning payment: light-app's payment detail and tracker
 * (`SheetHost.kt:1776-1865`). A payment in flight is read again every few
 * seconds until the node reports its outcome; it is never shown as failed
 * before that.
 */
export default function LightningPayment() {
  const { t } = useTranslation()
  const { paymentHash } = useLocalSearchParams<'/lightning/[chainId]/payment/[paymentHash]'>()
  const { scope } = useLightningRouteChain()
  const client = useQueryClient()
  const payment = useQuery({
    ...lightningQueries.payment(scope, paymentHash),
    // The row it was opened from: the page is whole at once, and the row's mark has where to land.
    initialData: () => paymentFromActivity(client, scope, paymentHash),
    initialDataUpdatedAt: 0,
  })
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
            <UiPage isKeyboardAware>
              <UiSkeleton label={t('Routing…')}>
                <PaymentSkeleton />
              </UiSkeleton>
            </UiPage>
          )
        }

        if (pay?.status === 'error' && (payment.isPending || isUnrecorded)) {
          return (
            <UnstartedPayment request={(pay.variables as PayInput).request} error={pay.error} />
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

/** The payment's page while it loads: its head, its facts and the folded details. */
function PaymentSkeleton() {
  return (
    <>
      <MoneyHeadSkeleton hasStatus hasDescription />
      <UiSkeleton.List rows={3} hasSeparators />
      <UiSkeleton.Line className='w-20' />
    </>
  )
}

/** The page's way out, and before it the way to pay the request again, when that is safe. */
function PaymentActions({ assetId, retried }: { assetId?: string; retried: string | null }) {
  const { t } = useTranslation()

  const leave = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <>
      {retried !== null && (
        <Link href={{ pathname: '/send', params: { assetId, recipient: retried } }} replace asChild>
          <Button size='lg'>{t('Try again')}</Button>
        </Link>
      )}
      <Button size='lg' variant='tertiary' onPress={leave}>
        {t('Done')}
      </Button>
    </>
  )
}

/** The pay call failed before the node recorded a payment: why, and what to do next. */
function UnstartedPayment({ request, error }: { request: PayableRequest; error: unknown }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { native, find } = useLightningAssets(scope)
  const { format, unitLabel } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const asset = request.kind === 'asset-invoice' ? find(request.assetId) : native
  const isUnknown = isLightningOutcomeUnknown(error)
  const requestText = request.kind === 'asset-invoice' ? request.wrapped : request.request

  const head = isUnknown
    ? {
        mark: <MoneyMark icon={ZapIcon} />,
        label: t('The payment may have gone out'),
        description: t('Check Activity before you pay again.'),
      }
    : {
        mark: <MoneyMark icon={XIcon} tone='danger' />,
        label: t('Payment failed'),
        description: errorMessage.ofError(
          error,
          t("The payment didn't go through. Nothing was paid."),
        ),
      }

  return (
    <ActionPage
      actions={<PaymentActions assetId={asset?.assetId} retried={isUnknown ? null : requestText} />}
    >
      <MoneyHead
        {...head}
        {...(asset &&
          request.amount !== null && {
            amount: {
              value: format(request.amount, asset, { bare: true, hideable: false }),
              unit: unitLabel(asset),
            },
          })}
      />
    </ActionPage>
  )
}

type ViewProps = {
  payment: LightningPaymentDetail
  refetch: () => Promise<unknown>
}

function PaymentView({ payment, refetch }: ViewProps) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const assets = useLightningAssets(scope)
  const { format, unitLabel } = useMsatFormat()
  const dates = useActivityDates()

  const { status } = payment
  const asset = assets.find(payment.assetId)
  const description = payment.description?.trim()
  const invoice = payment.bolt11 ?? payment.bolt12
  // The node reports an asset payment's inner invoice, which alone can't be paid again.
  const retried = status === 'failed' && asset?.isNative ? payment.bolt11 : null

  const mark = PAYMENT_MARKS[status]
  const head = {
    pending: {
      label: t('Payment in progress'),
      text: t('The payment runs in the background. You can keep using the app.'),
    },
    complete: {
      label: t('You paid'),
      text: dates.date(payment.completedAt ?? payment.createdAt),
    },
    failed: {
      label: t('Payment failed'),
      text: t("The payment didn't go through. Nothing was paid."),
    },
  }[status]

  return (
    <ActionPage
      onRefresh={refetch}
      actions={<PaymentActions assetId={asset?.assetId} retried={retried} />}
    >
      <MoneyHead
        mark={
          <MoneyMark
            {...mark.head}
            transition={{ tag: paymentTransitionTag(payment.paymentHash), rowIcon: mark.row }}
          />
        }
        label={head.label}
        description={head.text}
        {...(asset &&
          payment.amount !== null && {
            amount: {
              value: format(payment.amount, asset, { bare: true, hideable: false }),
              unit: unitLabel(asset),
            },
          })}
      >
        <PaymentStatusChip status={status} />
      </MoneyHead>

      <DetailList>
        <DetailRow label={t('Description')} value={description || '—'} />
        {status === 'complete' && (
          <DetailRow
            label={t('Fee')}
            value={
              asset ? format(payment.fee, asset, { full: true, hideable: false }) : UNKNOWN_AMOUNT
            }
          />
        )}
        <CopyFactRow
          label={t('Payment hash')}
          value={payment.paymentHash}
          copiedMessage={t('Payment hash copied')}
        />
      </DetailList>

      <UiAccordionSection>
        <UiAccordionSection.Trigger title={t('Details')} />
        <UiAccordionSection.Content>
          <DetailList>
            {asset && <DetailRow label={t('Asset')} value={asset.symbol} />}
            <DetailRow label={t('Created')} value={dates.date(payment.createdAt)} />
            {payment.parts !== null && (
              <DetailRow label={t('Parts')} value={String(payment.parts)} />
            )}
            {payment.destination !== null && (
              <CopyFactRow
                label={t('Destination')}
                value={payment.destination}
                copiedMessage={t('Destination copied')}
              />
            )}
            {payment.preimage !== null && (
              <CopyFactRow
                label={t('Preimage')}
                value={payment.preimage}
                copiedMessage={t('Preimage copied')}
              />
            )}
            {invoice !== null && (
              <CopyFactRow
                label={t('Invoice')}
                value={invoice}
                copiedMessage={t('Invoice copied')}
              />
            )}
          </DetailList>
        </UiAccordionSection.Content>
      </UiAccordionSection>
    </ActionPage>
  )
}
