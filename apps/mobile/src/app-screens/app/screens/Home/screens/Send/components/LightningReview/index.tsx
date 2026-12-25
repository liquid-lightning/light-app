import {
  isLightningError,
  isLightningOutcomeUnknown,
  type AssetId,
  type Msat,
  type PayableRequest,
  type PayInput,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { type Href, router, Stack } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { automaticMaxFee, MaxFeeRow } from '@/app-screens/app/components/MaxFeeRow'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { RequestAmountStep } from '@/app-screens/app/components/RequestAmountStep'
import { SendLimitAlert } from '@/app-screens/app/components/SendLimitAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useNow } from '@/app-screens/app/hooks/use-now'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import { DetailList } from '@/common/DetailList'
import { RequestPreview } from '@/common/lightning/RequestPreview'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyHeadSkeleton, MoneyMark } from '@/common/MoneyHead'
import { emitter } from '@/core'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { PaySummary, type PayWith, QUOTED_TIER } from './components/PaySummary'
import { AUTOMATIC, PayWithPicker } from './components/PayWithPicker'

type Props = {
  request: PayableRequest
  /** The network the request is paid on, with the account: its family's Lightning read it. */
  lightningChain: ScopedChain
  onBack: () => void
}

/**
 * A Lightning request from the Send field: how much, when it names no amount, then its decoded
 * preview, how to pay it, and Pay.
 */
export function LightningReview({ request, lightningChain, onBack }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = lightningChain
  const assets = useLightningAssets(scope)
  const balances = useQuery(lightningQueries.balances(scope))
  const { native } = assets
  const requestAsset = request.kind === 'asset-invoice' ? assets.find(request.assetId) : native
  // The request names no amount: the payer types it, paid in the native asset only.
  const needsAmount = request.kind !== 'asset-invoice' && request.amount === null
  const [amount, setAmount] = useState<Msat | null>(null)
  const [isAmountSet, setIsAmountSet] = useState(false)

  if (native && needsAmount && !isAmountSet) {
    return (
      <>
        <Stack.Screen
          options={{
            title: t('Pay over Lightning'),
            gestureEnabled: false,
            headerBackVisible: true,
          }}
        />
        <RequestAmountStep
          request={request}
          native={native}
          canSend={balances.data?.assets.find(({ assetId }) => assetId === native.assetId)?.canSend}
          amount={amount}
          openChannelHref={{
            pathname: '/lightning/[chainId]/open-channel',
            params: { chainId: chain.id, assetId: native.assetId },
          }}
          onBack={onBack}
          onSubmit={next => {
            setAmount(next)
            setIsAmountSet(true)
          }}
        />
      </>
    )
  }

  if (native && requestAsset) {
    return (
      <PayForm
        request={request}
        lightningChain={lightningChain}
        native={native}
        requestAsset={requestAsset}
        issued={assets.issued}
        find={assets.find}
        typedAmount={amount}
        onBack={needsAmount ? () => setIsAmountSet(false) : onBack}
      />
    )
  }

  // Only the node's asset list can still name the request's asset.
  if (assets.providerAssets.isPending) return <LoadingReview onBack={onBack} />

  return (
    <UnreadRequest
      onBack={onBack}
      {...(assets.providerAssets.isError && {
        onRetry: () => void assets.providerAssets.refetch(),
      })}
    />
  )
}

/** The request's asset is not one the node knows, or what it knows could not be read. */
function UnreadRequest({ onBack, onRetry }: { onBack: () => void; onRetry?: () => void }) {
  const { t } = useTranslation()

  useStepBack({ onBack })

  return (
    <ActionPage
      actions={
        onRetry && (
          <Button size='lg' onPress={onRetry}>
            {t('Try again')}
          </Button>
        )
      }
    >
      <Stack.Screen options={{ title: t('Pay over Lightning'), gestureEnabled: false }} />
      <MutationErrorAlert
        message={
          onRetry
            ? t("Couldn't read the node's assets. Try again.")
            : t("The Lightning service doesn't support this invoice's asset.")
        }
      />
    </ActionPage>
  )
}

// How many rows the loading request preview shows: a BOLT11 invoice's, whose amount is in the head.
const PREVIEW_SKELETON_ROWS = 3

/** The review still loading, shaped like it: the head and the request preview. */
function LoadingReview({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation()

  useStepBack({ onBack })

  return (
    <UiPage>
      <Stack.Screen options={{ title: t('Pay over Lightning'), gestureEnabled: false }} />
      <UiSkeleton label={t('Loading')}>
        <MoneyHeadSkeleton />
        <UiSkeleton.List rows={PREVIEW_SKELETON_ROWS} hasSeparators />
      </UiSkeleton>
    </UiPage>
  )
}

// An invoice open on the screen runs out there.
const EXPIRY_TICK_MS = 1000

type FormProps = Props & {
  native: LightningDisplayAsset
  requestAsset: LightningDisplayAsset
  issued: LightningDisplayAsset[]
  find: (assetId: AssetId) => LightningDisplayAsset | undefined
  /** What the payer typed for a request that names no amount; null for one that does. */
  typedAmount: Msat | null
}

function PayForm({
  request,
  lightningChain,
  native,
  requestAsset,
  issued,
  find,
  typedAmount,
  onBack,
}: FormProps) {
  const { t } = useTranslation()
  const { chain, scope } = lightningChain
  const { format, unitLabel } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const pay = useMutation(lightningMutations.pay(scope))
  const balances = useQuery(lightningQueries.balances(scope))
  // The payer's own limit on the fee; null: automatic.
  const [maxFee, setMaxFee] = useState<Msat | null>(null)

  // light-app: an asset invoice pays Automatic or with any asset; a BOLT11 with a
  // fixed amount also with an issued asset, through a swap (`SheetHost.kt:1236`).
  const payWithChoices = (() => {
    if (request.kind === 'asset-invoice') return [native, ...issued]
    if (request.kind === 'bolt11' && typedAmount === null && issued.length > 0) {
      return [native, ...issued]
    }

    return []
  })()

  const [payWithValue, setPayWithValue] = useState<string>(
    request.kind === 'asset-invoice' ? AUTOMATIC : native.assetId,
  )
  const payWith = ((): PayWith => {
    if (payWithValue === AUTOMATIC) return { kind: 'automatic' }

    const asset = find(payWithValue)

    if (!asset || asset.assetId === requestAsset.assetId) return { kind: 'direct' }

    return { kind: 'swap', asset }
  })()
  const isNativePayment = request.kind !== 'asset-invoice' && payWith.kind === 'direct'
  const payAmount = request.amount ?? typedAmount

  // The payment as the page reads now.
  const payInput: Omit<PayInput, 'idempotencyKey'> = {
    request,
    fromAssetId: payWithValue === AUTOMATIC ? null : payWithValue,
    // The tier is the provider's default, the medium one quoted (light-app `SheetHost.kt:968`).
    ...(isNativePayment && typedAmount !== null && { amount: typedAmount }),
    // The limit the page shows, sent even when automatic: the node keeps to what was read.
    ...(isNativePayment &&
      payAmount !== null && { options: { maxFee: maxFee ?? automaticMaxFee(payAmount) } }),
  }
  const idempotencyKey = useIdempotencyKey(payInput)

  // An asset invoice is priced whatever the choice (Automatic shows the swap
  // fallback); a native request only when an issued asset pays it.
  const quote = useQuery({
    ...lightningQueries.quote(scope, {
      request,
      fromAssetId: payWith.kind === 'swap' ? payWith.asset.assetId : null,
    }),
    enabled: request.kind === 'asset-invoice' || payWith.kind === 'swap',
  })
  const isPriced = request.kind === 'asset-invoice' || payWith.kind === 'swap'
  // A swap needs the quoted tier of the chosen asset; light-app disables Pay without it.
  const canPay =
    payWith.kind !== 'swap' ||
    (quote.data?.fromAssetId === payWith.asset.assetId &&
      quote.data.tiers.some(tier => tier.name === QUOTED_TIER))

  const isLocked = pay.isPending
  const leaveBy = useStepBack({ onBack: isLocked ? null : onBack })

  // An asset invoice reports no expiry.
  const now = useNow(EXPIRY_TICK_MS)
  const isExpired =
    request.kind === 'bolt11' && request.expiresAt !== null && request.expiresAt <= now

  // What leaves the channels, and of which asset; Automatic swaps when it is short.
  const spent = ((): { asset: LightningDisplayAsset; amount: Msat | null } => {
    if (payWith.kind !== 'swap') return { asset: requestAsset, amount: payAmount }

    const tier = quote.data?.tiers.find(({ name }) => name === QUOTED_TIER)

    return { asset: payWith.asset, amount: canPay ? (tier?.fromAmount ?? null) : null }
  })()
  const spendable = balances.data?.assets.find(
    ({ assetId }) => assetId === spent.asset.assetId,
  )?.canSend
  const isAboveSendable =
    payWith.kind !== 'automatic' &&
    spendable !== undefined &&
    spent.amount !== null &&
    BigInt(spent.amount) > BigInt(spendable)

  // The review is gone by the time the call answers, so a refusal shows as a
  // toast. An unknown outcome is no refusal: the payment's row follows it.
  const reportRefusal = (error: unknown) => {
    if (isLightningOutcomeUnknown(error)) return

    // The core refuses a new payment of a BOLT12 request while an earlier one's outcome is
    // unknown; the earlier one's Activity row can clear it.
    const message =
      request.kind === 'bolt12' && isLightningError(error, 'invalid-state')
        ? t(
            'An earlier payment of this request may have gone through. Check Activity: you can pay again only after you confirm.',
          )
        : errorMessage.ofError(error, t("Couldn't send the payment. Try again."))

    void emitter.emit('error', { message })
  }

  const confirm = () => {
    // light-app pays in the background and tracks the payment: a request with a
    // payment hash opens its tracker at once, a BOLT12 one the asset's activity,
    // where its live row follows the call.
    void pay.mutateAsync({ ...payInput, idempotencyKey }).catch(reportRefusal)
    const next: Href =
      request.kind === 'bolt12'
        ? { pathname: '/asset', params: { assetId: native.assetId, tab: 'activity' } }
        : {
            pathname: '/lightning/[chainId]/payment/[paymentHash]',
            params: { chainId: chain.id, paymentHash: request.paymentHash },
          }

    leaveBy(() => router.replace(next))
  }

  const payLabel = (() => {
    if (spent.amount === null) return t('Pay')

    const amount = format(spent.amount, spent.asset, { hideable: false })

    // A swap's price moves until it is made.
    return payWith.kind === 'swap'
      ? t('Pay ≈ {{amount}}', { amount })
      : t('Pay {{amount}}', { amount })
  })()

  return (
    <ActionPage
      actions={
        <UiButtonPending
          size='lg'
          isPending={isLocked}
          pendingLabel={t('Paying…')}
          isDisabled={!canPay || isExpired || isAboveSendable}
          onPress={confirm}
        >
          {payLabel}
        </UiButtonPending>
      }
    >
      <Stack.Screen
        options={{
          title: t('Pay over Lightning'),
          gestureEnabled: false,
          headerBackVisible: !isLocked,
        }}
      />

      <MoneyHead
        mark={<MoneyMark icon={ZapIcon} tone='accent' isFilled />}
        label={t('You pay')}
        {...(payAmount !== null && {
          amount: {
            value: format(payAmount, requestAsset, { bare: true, hideable: false }),
            unit: unitLabel(requestAsset),
          },
        })}
      />

      <RequestPreview
        request={request}
        requestAsset={requestAsset}
        showsAmount={false}
        isExpired={isExpired}
        network={chain.name}
      />

      {isExpired && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('This invoice has expired')}</Alert.Title>
            <Alert.Description>{t('Ask for a new one.')}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {!isExpired && isAboveSendable && (
        <SendLimitAlert
          canSend={spendable}
          asset={spent.asset}
          openChannelHref={{
            pathname: '/lightning/[chainId]/open-channel',
            params: { chainId: chain.id, assetId: spent.asset.assetId },
          }}
        />
      )}

      {payWithChoices.length > 0 && (
        <PayWithPicker
          value={payWithValue}
          onChange={setPayWithValue}
          assets={payWithChoices}
          requestAsset={requestAsset}
          hasAutomatic={request.kind === 'asset-invoice'}
          isDisabled={isLocked}
        />
      )}

      {request.kind === 'bolt11' && typedAmount !== null && issued.length > 0 && (
        <UiText variant='body-small' className='text-muted'>
          {t('Paying with another asset needs a BOLT11 invoice with a fixed amount.')}
        </UiText>
      )}

      {isPriced && payAmount !== null && (
        <PaySummary
          amount={payAmount}
          requestAsset={requestAsset}
          payWith={payWith}
          quote={quote}
          find={find}
        />
      )}

      {isNativePayment && payAmount !== null && (
        <DetailList>
          <MaxFeeRow
            amount={payAmount}
            value={maxFee}
            asset={native}
            isDisabled={isLocked}
            onChange={setMaxFee}
          />
        </DetailList>
      )}
    </ActionPage>
  )
}
