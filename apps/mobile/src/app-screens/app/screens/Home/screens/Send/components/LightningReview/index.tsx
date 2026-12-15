import { zodResolver } from '@hookform/resolvers/zod'
import {
  isLightningError,
  isLightningOutcomeUnknown,
  type Msat,
  type PayableRequest,
  type PayInput,
  type PaymentResult,
  type PayOptions,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { Href } from 'expo-router'
import {
  Accordion,
  Alert,
  Button,
  Description,
  FieldError,
  InputGroup,
  Label,
  ListGroup,
  Radio,
  RadioGroup,
  Separator,
  SkeletonGroup,
  TextField,
} from 'heroui-native'
import { Fragment, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { useIdempotencyKey } from '@/api/idempotency-key'
import {
  clearUnresolvedPayment,
  lightningMutations,
  lightningQueries,
} from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { MsatAmountField } from '@/app-screens/app/screens/Home/lightning/components/MsatAmountField'
import {
  parseWholeNumber,
  splitList,
  U32_MAX,
} from '@/app-screens/app/screens/Home/lightning/form-scalars'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/lightning/hooks/use-read-msat-amount'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { UiText } from '@/ui/UiText'

import { PayAgainDialog } from './components/PayAgainDialog'
import { PaySummary, type PayWith, QUOTED_TIER } from './components/PaySummary'
import { RequestPreview } from './components/RequestPreview'

/** A payment the node answered: what it paid, and how it ended. */
export type PaidRequest = {
  result: PaymentResult
  /** What the request asked for, in `asset`; null when the node did not say. */
  amount: Msat | null
  asset: LightningDisplayAsset
}

type Props = {
  request: PayableRequest
  onBack: () => void
  /** A BOLT12 payment's answer; a request with a payment hash opens its tracker instead. */
  onPaid: (paid: PaidRequest) => void
}

/** A Lightning request from the Send field: its decoded preview, how to pay it, and Pay. */
export function LightningReview({ request, onBack, onPaid }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const assets = useLightningAssets(scope)
  const { native } = assets
  const requestAsset = request.kind === 'asset-invoice' ? assets.find(request.rawAssetId) : native

  if (native && requestAsset) {
    return (
      <PayForm
        request={request}
        native={native}
        requestAsset={requestAsset}
        issued={assets.issued}
        find={assets.find}
        onBack={onBack}
        onPaid={onPaid}
      />
    )
  }

  // Only the node's asset list can still name the request's asset.
  if (assets.providerAssets.isPending) return <LoadingReview />

  return (
    <PageFrame
      footer={
        <View className='flex-row gap-3'>
          <Button variant='secondary' className='flex-1' onPress={onBack}>
            {t('Back')}
          </Button>
          {assets.providerAssets.isError && (
            <Button className='flex-1' onPress={() => void assets.providerAssets.refetch()}>
              {t('Try again')}
            </Button>
          )}
        </View>
      }
    >
      <Alert status='danger'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>
            {assets.providerAssets.isError
              ? t("Couldn't read the node's assets. Try again.")
              : t("The Lightning service doesn't support this invoice's asset.")}
          </Alert.Title>
        </Alert.Content>
      </Alert>
    </PageFrame>
  )
}

// How many rows the loading request preview shows: a BOLT11 invoice's.
const PREVIEW_SKELETON_ROWS = 4

/** The review still loading, shaped like it: the heading, the request preview, Back and Pay. */
function LoadingReview() {
  const { t } = useTranslation()

  return (
    <PageFrame>
      <SkeletonGroup className='gap-6' accessibilityLabel={t('Loading')}>
        <View className='gap-1'>
          <SkeletonGroup.Item className='h-5 w-1/2 rounded-md' />
          <SkeletonGroup.Item className='h-8 w-2/3 rounded-md' />
        </View>
        <ListGroup>
          {Array.from({ length: PREVIEW_SKELETON_ROWS }, (_, index) => (
            <Fragment key={index}>
              {index > 0 && <Separator />}
              <View className='flex-row items-center justify-between gap-3 p-4'>
                <SkeletonGroup.Item className='h-4 w-20 rounded-md' />
                <SkeletonGroup.Item className='h-4 w-28 rounded-md' />
              </View>
            </Fragment>
          ))}
        </ListGroup>
        <View className='flex-row gap-3'>
          <SkeletonGroup.Item className='h-12 flex-1 rounded-full' />
          <SkeletonGroup.Item className='h-12 flex-1 rounded-full' />
        </View>
      </SkeletonGroup>
    </PageFrame>
  )
}

// The radio value of Automatic; every other value is an asset id.
const AUTOMATIC = 'automatic'

type FormProps = Props & {
  native: LightningDisplayAsset
  requestAsset: LightningDisplayAsset
  issued: LightningDisplayAsset[]
  find: (rawAssetId: string) => LightningDisplayAsset | undefined
}

function PayForm({ request, native, requestAsset, issued, find, onBack, onPaid }: FormProps) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format, parse, unitLabel } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const pay = useMutation(lightningMutations.pay(scope))

  // The request names no amount: the payer types it, paid in the native asset only.
  const needsAmount = request.kind !== 'asset-invoice' && request.amount === null
  // light-app: an asset invoice pays Automatic or with any asset; a BOLT11 with a
  // fixed amount also with an issued asset, through a swap (`SheetHost.kt:1236`).
  const payWithChoices = (() => {
    if (request.kind === 'asset-invoice') return [native, ...issued]
    if (request.kind === 'bolt11' && !needsAmount && issued.length > 0) return [native, ...issued]

    return []
  })()

  const formSchema = useMemo(() => {
    const wholeNumberIssueOf = (input: string, max: number) =>
      parseWholeNumber(input, max) === null ? t('Enter a whole number.') : null

    return z
      .object({
        payWith: z.string(),
        amount: z.string(),
        maxFee: z.string(),
        retryFor: z.string(),
        maxDelay: z.string(),
        partial: z.string(),
        layers: z.string(),
      })
      .superRefine((values, ctx) => {
        // A Lightning payment takes msat.
        const amountIssue = needsAmount
          ? readAmount(values.amount, native, { allowsMsat: true }).issue
          : null

        if (amountIssue) ctx.addIssue({ code: 'custom', path: ['amount'], message: amountIssue })

        // Options are xpay's: they apply to native payments only.
        if (request.kind === 'asset-invoice' || values.payWith !== native.rawAssetId) return

        if (values.maxFee !== '' && parse(values.maxFee, native) === null) {
          ctx.addIssue({ code: 'custom', path: ['maxFee'], message: t('Enter a valid amount.') })
        }

        const wholeNumbers = [
          ['retryFor', U32_MAX],
          ['maxDelay', U32_MAX],
          ['partial', Number.MAX_SAFE_INTEGER],
        ] as const

        for (const [field, max] of wholeNumbers) {
          const issue = values[field] === '' ? null : wholeNumberIssueOf(values[field], max)

          if (issue) ctx.addIssue({ code: 'custom', path: [field], message: issue })
        }
      })
  }, [t, parse, readAmount, native, needsAmount, request.kind])

  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      payWith: request.kind === 'asset-invoice' ? AUTOMATIC : native.rawAssetId,
      amount: '',
      maxFee: '',
      retryFor: '',
      maxDelay: '',
      partial: '',
      layers: '',
    },
  })

  const [payWithValue, amountInput, maxFee, retryFor, maxDelay, partial, layers] = useWatch({
    control,
    name: ['payWith', 'amount', 'maxFee', 'retryFor', 'maxDelay', 'partial', 'layers'],
  })
  const payWith = ((): PayWith => {
    if (payWithValue === AUTOMATIC) return { kind: 'automatic' }

    const asset = find(payWithValue)

    if (!asset || asset.rawAssetId === requestAsset.rawAssetId) return { kind: 'direct' }

    return { kind: 'swap', asset }
  })()
  const isNativePayment = request.kind !== 'asset-invoice' && payWith.kind === 'direct'
  const payAmount = request.amount ?? parse(amountInput, native)

  // The payment as the form reads now; Pay sends it once the form is valid.
  const payInput = ((): Omit<PayInput, 'idempotencyKey'> => {
    const options: PayOptions = {
      ...(maxFee !== '' && { maxFee: parse(maxFee, native) ?? undefined }),
      ...(retryFor !== '' && { retryForSecs: Number(retryFor) }),
      ...(maxDelay !== '' && { maxDelay: Number(maxDelay) }),
      ...(partial !== '' && { partial }),
    }
    const layerList = splitList(layers)

    if (layerList.length > 0) options.layers = layerList

    const amount = needsAmount ? parse(amountInput, native) : null

    return {
      request,
      fromRawAssetId: payWithValue === AUTOMATIC ? null : payWithValue,
      // The tier is the provider's default, the medium one quoted (light-app `SheetHost.kt:968`).
      ...(isNativePayment && amount !== null && { amount }),
      ...(isNativePayment && Object.keys(options).length > 0 && { options }),
    }
  })()
  // Paying again after a blocked BOLT12 payment is a new move: the earlier key keeps rejecting.
  const [payAttempt, setPayAttempt] = useState(0)
  const idempotencyKey = useIdempotencyKey({ ...payInput, payAttempt })
  const [isPayAgainOpen, setIsPayAgainOpen] = useState(false)

  // An asset invoice is priced whatever the choice (Automatic shows the swap
  // fallback); a native request only when an issued asset pays it.
  const quote = useQuery({
    ...lightningQueries.quote(scope, {
      request,
      fromRawAssetId: payWith.kind === 'swap' ? payWith.asset.rawAssetId : null,
    }),
    enabled: request.kind === 'asset-invoice' || payWith.kind === 'swap',
  })
  const isPriced = request.kind === 'asset-invoice' || payWith.kind === 'swap'
  // A swap needs the quoted tier of the chosen asset; light-app disables Pay without it.
  const canPay =
    payWith.kind !== 'swap' ||
    (quote.data?.fromRawAssetId === payWith.asset.rawAssetId &&
      quote.data.tiers.some(tier => tier.name === QUOTED_TIER))

  const isPending = isSubmitting || pay.isPending
  // Only a BOLT12 payment can end here unknown (a request with a payment hash
  // answers `pending`): the review locks, since a new one would pay twice.
  const outcomeUnknown = isLightningOutcomeUnknown(pay.error)
  const isLocked = isPending || outcomeUnknown

  // The core refuses a new payment of a BOLT12 request while an earlier one's outcome is unknown;
  // an offer's never resolves on its own, so the user may pay again once they checked Activity.
  const isBlockedByEarlierPayment =
    request.kind === 'bolt12' && isLightningError(pay.error, 'invalid-state')

  const payAgain = () => {
    if (request.kind !== 'bolt12') return

    clearUnresolvedPayment(scope, request.request)
    pay.reset()
    setPayAttempt(attempt => attempt + 1)
    setIsPayAgainOpen(false)
  }

  const failure = (() => {
    if (!pay.error) return null
    if (isBlockedByEarlierPayment) {
      return t(
        'An earlier payment of this request may have gone through. Check Activity: you can pay again only after you confirm.',
      )
    }

    return errorMessage.ofError(pay.error, t("Couldn't send the payment. Try again."))
  })()

  const confirm = (exit: (href: Href) => void) =>
    void handleSubmit(async () => {
      const input = { ...payInput, idempotencyKey }

      // light-app pays in the background and tracks the payment: a request with a
      // payment hash opens its tracker at once, while the module follows the call.
      if (request.kind !== 'bolt12') {
        pay.mutate(input)
        exit({
          pathname: '/lightning/payment/[paymentHash]',
          params: { paymentHash: request.paymentHash },
        })

        return
      }

      try {
        const result = await pay.mutateAsync(input)

        onPaid({ result, amount: payInput.amount ?? request.amount, asset: requestAsset })
      } catch {
        // The mutation's error state shows the failure.
      }
    })()

  return (
    <ReviewPage
      title={t('Pay over Lightning')}
      confirmLabel={
        isNativePayment && payAmount !== null
          ? t('Pay {{amount}}', { amount: format(payAmount, native) })
          : t('Pay')
      }
      pendingLabel={t('Paying…')}
      onConfirm={confirm}
      isConfirmDisabled={!isValid || !canPay}
      isPending={isPending}
      outcomeUnknown={outcomeUnknown}
      unknownDescription={t(
        'It may have gone through. Check Activity before you pay this request again.',
      )}
      failure={failure}
      failureAction={
        isBlockedByEarlierPayment && (
          <>
            <Button variant='secondary' onPress={() => setIsPayAgainOpen(true)}>
              {t('Pay again anyway')}
            </Button>
            <PayAgainDialog
              isOpen={isPayAgainOpen}
              onOpenChange={setIsPayAgainOpen}
              onConfirm={payAgain}
            />
          </>
        )
      }
      onBack={onBack}
    >
      <RequestPreview request={request} requestAsset={requestAsset} />

      {needsAmount && (
        <Controller
          control={control}
          name='amount'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <MsatAmountField
              ref={ref}
              value={value}
              onChange={onChange}
              onBlur={onBlur}
              error={error?.message}
              asset={native}
              label={t('Amount to pay ({{unit}})', { unit: unitLabel(native) })}
              isDisabled={isLocked}
            />
          )}
        />
      )}

      {payWithChoices.length > 0 && (
        <Controller
          control={control}
          name='payWith'
          render={({ field: { value, onChange } }) => (
            <View className='gap-2'>
              <Label>{t('Pay with')}</Label>
              <RadioGroup
                accessibilityLabel={t('Pay with')}
                value={value}
                isDisabled={isLocked}
                onValueChange={onChange}
              >
                {request.kind === 'asset-invoice' && (
                  <RadioGroup.Item value={AUTOMATIC}>
                    <View className='flex-1'>
                      <Label>{t('Automatic')}</Label>
                      <Description>
                        {t('Directly in {{symbol}}, or through a swap if you hold too little.', {
                          symbol: requestAsset.symbol,
                        })}
                      </Description>
                    </View>
                    <Radio />
                  </RadioGroup.Item>
                )}
                {payWithChoices.map(asset => (
                  <RadioGroup.Item key={asset.rawAssetId} value={asset.rawAssetId}>
                    <View className='flex-1'>
                      <Label>{asset.symbol}</Label>
                      {asset.rawAssetId !== requestAsset.rawAssetId && (
                        <Description>{t('Through the swap service')}</Description>
                      )}
                    </View>
                    <Radio />
                  </RadioGroup.Item>
                ))}
              </RadioGroup>
            </View>
          )}
        />
      )}

      {request.kind === 'bolt11' && needsAmount && issued.length > 0 && (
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

      {isNativePayment && (
        <Accordion selectionMode='single'>
          <Accordion.Item value='advanced'>
            <Accordion.Trigger>
              <UiText variant='title-small' className='flex-1'>
                {t('Advanced options')}
              </UiText>
              <Accordion.Indicator />
            </Accordion.Trigger>
            <Accordion.Content className='gap-4'>
              <Controller
                control={control}
                name='maxFee'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <MsatAmountField
                    ref={ref}
                    value={value}
                    onChange={onChange}
                    onBlur={onBlur}
                    error={error?.message}
                    asset={native}
                    label={t('Maximum fee ({{unit}})', { unit: unitLabel(native) })}
                    placeholder={t('Automatic')}
                    isDisabled={isLocked}
                  />
                )}
              />
              <Controller
                control={control}
                name='retryFor'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isLocked} isInvalid={!!error}>
                    <Label>{t('Retry for (seconds)')}</Label>
                    <InputGroup>
                      <InputGroup.Input
                        ref={ref}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        placeholder='60'
                        keyboardType='number-pad'
                      />
                    </InputGroup>
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
              <Controller
                control={control}
                name='maxDelay'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isLocked} isInvalid={!!error}>
                    <Label>{t('Maximum delay (blocks)')}</Label>
                    <InputGroup>
                      <InputGroup.Input
                        ref={ref}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType='number-pad'
                      />
                    </InputGroup>
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
              <Controller
                control={control}
                name='partial'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isLocked} isInvalid={!!error}>
                    <Label>{t('Partial amount (msat)')}</Label>
                    <InputGroup>
                      <InputGroup.Input
                        ref={ref}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType='number-pad'
                      />
                    </InputGroup>
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
              <Controller
                control={control}
                name='layers'
                render={({ field: { value, onChange, onBlur, ref } }) => (
                  <TextField isDisabled={isLocked}>
                    <Label>{t('Layers')}</Label>
                    <InputGroup>
                      <InputGroup.Input
                        ref={ref}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        autoCapitalize='none'
                        autoCorrect={false}
                      />
                    </InputGroup>
                    <Description>{t('askrene layers, comma-separated')}</Description>
                  </TextField>
                )}
              />
            </Accordion.Content>
          </Accordion.Item>
        </Accordion>
      )}
    </ReviewPage>
  )
}
