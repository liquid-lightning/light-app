import { zodResolver } from '@hookform/resolvers/zod'
import {
  isLightningError,
  type Msat,
  type PayableRequest,
  type PaymentResult,
  type PayInput,
  type PayOptions,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { Alert } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { automaticMaxFee, MaxFeeRow } from '@/app-screens/app/components/MaxFeeRow'
import { MsatAmountField } from '@/app-screens/app/components/MsatAmountField'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useNow } from '@/app-screens/app/hooks/use-now'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import { RequestPreview } from '@/common/lightning/RequestPreview'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyMark } from '@/common/MoneyHead'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { ParameterForm } from '../../components/ParameterForm'
import { type Parameter, ParameterList } from '../../components/ParameterList'
import { WarningNote } from '../../components/WarningNote'
import { parseWholeNumber, splitList, U32_MAX } from '../../form-scalars'

/** A request the node's parameters apply to: paid in the native asset. */
export type NativeRequest = Extract<PayableRequest, { kind: 'bolt11' | 'bolt12' }>

/** What the person set for a payment, kept to try it again. */
export type PaymentDraft = {
  /** As typed, for a request that names no amount. */
  amount: string
  /** Null: automatic. */
  maxFee: Msat | null
  options: Omit<PayOptions, 'maxFee'>
}

export const EMPTY_DRAFT: PaymentDraft = { amount: '', maxFee: null, options: {} }

// An invoice open on the screen runs out there.
const EXPIRY_TICK_MS = 1000

type Props = {
  request: NativeRequest
  native: LightningDisplayAsset
  draft: PaymentDraft
  onBack: () => void
  onPaid: (paid: { result: PaymentResult; amount: Msat }, draft: PaymentDraft) => void
}

/** What is paid, the most it costs, and what the node is told about it. */
export function PaymentForm({ request, native, draft, onBack, onPaid }: Props) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { format, parse, toInputText, unitLabel } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const pay = useMutation(lightningMutations.pay(scope))
  const balances = useQuery(lightningQueries.balances(scope))
  const [maxFee, setMaxFee] = useState(draft.maxFee)
  const [options, setOptions] = useState(draft.options)
  const needsAmount = request.amount === null

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string() }).superRefine(({ amount }, ctx) => {
        const issue = needsAmount ? readAmount(amount, native, { allowsMsat: true }).issue : null

        if (issue !== null) ctx.addIssue({ code: 'custom', path: ['amount'], message: issue })
      }),
    [readAmount, native, needsAmount],
  )
  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { amount: draft.amount },
  })
  const amountText = useWatch({ control, name: 'amount' })
  const typedAmount = needsAmount ? parse(amountText, native) : null
  const requestAmount = request.amount ?? typedAmount
  const { partial } = options
  // What leaves this wallet: the person's part, or the whole request.
  const payAmount = partial ?? requestAmount

  // The payment as the page reads now; Pay sends it once it can go.
  const payInput: Omit<PayInput, 'idempotencyKey'> = {
    request,
    fromAssetId: native.assetId,
    ...(typedAmount !== null && { amount: typedAmount }),
    options: {
      ...options,
      // The limit the page shows, sent even when automatic: the node keeps to what was read.
      ...(payAmount !== null && { maxFee: maxFee ?? automaticMaxFee(payAmount) }),
    },
  }
  const idempotencyKey = useIdempotencyKey(payInput)

  const isPending = isSubmitting || pay.isPending

  // A payment can take as long as its retry time: leaving meanwhile leaves the page, and the
  // account's activity follows the payment.
  useStepBack({ isActive: !isPending, onBack })

  const now = useNow(EXPIRY_TICK_MS)
  const isExpired =
    request.kind === 'bolt11' && request.expiresAt !== null && request.expiresAt <= now
  const canSend = balances.data?.assets.find(({ assetId }) => assetId === native.assetId)?.canSend
  const isAboveSendable =
    canSend !== undefined && payAmount !== null && BigInt(payAmount) > BigInt(canSend)
  // The amount can be lowered after the part of it was set.
  const isPartialAboveRequest =
    partial !== undefined && requestAmount !== null && BigInt(partial) > BigInt(requestAmount)

  const onSubmit = handleSubmit(async ({ amount }) => {
    if (payAmount === null) return

    try {
      const result = await pay.mutateAsync({ ...payInput, idempotencyKey })

      onPaid({ result, amount: payAmount }, { amount, maxFee, options })
    } catch {
      // The mutation's error state shows the failure.
    }
  })

  const failure = (() => {
    if (!pay.error) return null

    // The core refuses a new payment of a BOLT12 request while an earlier one's outcome is unknown.
    return request.kind === 'bolt12' && isLightningError(pay.error, 'invalid-state')
      ? t(
          'An earlier payment of this request may have gone through. Check Activity: you can pay again only after you confirm.',
        )
      : errorMessage.ofError(pay.error, t("Couldn't send the payment. Try again."))
  })()

  const setOption = (option: PaymentDraft['options']) =>
    setOptions(current => ({ ...current, ...option }))

  const wholeNumberIssue = (text: string) =>
    parseWholeNumber(text, U32_MAX) === null ? t('Enter a whole number.') : null

  const partialWarning = (
    <WarningNote
      title={t('This pays only a part of the invoice')}
      description={t('The payment completes only once someone else pays the rest.')}
    />
  )

  const parameters: Parameter[] = [
    {
      key: 'retryFor',
      label: t('Retry for'),
      description: t('How long the node looks for a route.'),
      value:
        options.retryForSecs === undefined
          ? null
          : t('{{seconds}} s', { seconds: options.retryForSecs }),
      renderForm: closeWith => (
        <ParameterForm
          label={t('Retry for')}
          initial={options.retryForSecs?.toString() ?? null}
          issueOf={wholeNumberIssue}
          isNumber
          placeholder='60'
          hint={t('In seconds')}
          onSave={text => closeWith(() => setOption({ retryForSecs: Number(text) }))}
          onRemove={() => closeWith(() => setOption({ retryForSecs: undefined }))}
        />
      ),
    },
    {
      key: 'maxDelay',
      label: t('Maximum delay'),
      description: t('The longest a stuck payment can hold your money.'),
      value:
        options.maxDelay === undefined
          ? null
          : t('{{blocks}} blocks', { blocks: options.maxDelay }),
      renderForm: closeWith => (
        <ParameterForm
          label={t('Maximum delay')}
          initial={options.maxDelay?.toString() ?? null}
          issueOf={wholeNumberIssue}
          isNumber
          hint={t('In blocks')}
          onSave={text => closeWith(() => setOption({ maxDelay: Number(text) }))}
          onRemove={() => closeWith(() => setOption({ maxDelay: undefined }))}
        />
      ),
    },
    {
      key: 'partial',
      label: t('Partial amount'),
      description: t('Pay only your part of the invoice.'),
      value: partial === undefined ? null : format(partial, native, { hideable: false }),
      warning: partialWarning,
      renderForm: closeWith => (
        <ParameterForm
          label={t('Partial amount')}
          initial={partial === undefined ? null : toInputText(partial, native)}
          issueOf={text =>
            readAmount(text, native, { allowsMsat: true, available: requestAmount }).issue
          }
          amountAsset={native}
          note={partialWarning}
          onSave={text => closeWith(() => setOption({ partial: parse(text, native) ?? undefined }))}
          onRemove={() => closeWith(() => setOption({ partial: undefined }))}
        />
      ),
    },
    {
      key: 'layers',
      label: t('Layers'),
      description: t("The node's own sets of routing data to use."),
      value: options.layers?.join(', ') ?? null,
      renderForm: closeWith => (
        <ParameterForm
          label={t('Layers')}
          initial={options.layers?.join(', ') ?? null}
          issueOf={text => (splitList(text).length === 0 ? t('Enter at least one name.') : null)}
          hint={t('Names, separated by commas')}
          onSave={text => closeWith(() => setOption({ layers: splitList(text) }))}
          onRemove={() => closeWith(() => setOption({ layers: undefined }))}
        />
      ),
    },
  ]

  return (
    <ActionPage
      hasFields
      actions={
        <UiButtonPending
          size='lg'
          isPending={isPending}
          pendingLabel={t('Paying…')}
          isDisabled={!isValid || isExpired || isAboveSendable || isPartialAboveRequest}
          onPress={() => void onSubmit()}
        >
          {payAmount === null
            ? t('Pay')
            : t('Pay {{amount}}', { amount: format(payAmount, native, { hideable: false }) })}
        </UiButtonPending>
      }
    >
      <Stack.Screen options={{ gestureEnabled: false }} />

      <MoneyHead
        mark={<MoneyMark icon={ZapIcon} tone='accent' isFilled />}
        label={t('You pay')}
        {...(payAmount !== null && {
          amount: {
            value: format(payAmount, native, { bare: true, hideable: false }),
            unit: unitLabel(native),
          },
        })}
      />

      {isPending && (
        <UiText variant='body-medium' className='text-muted text-center'>
          {t('The payment runs in the background. You can keep using the app.')}
        </UiText>
      )}

      <RequestPreview
        request={request}
        requestAsset={native}
        showsAmount={request.amount === null || partial !== undefined}
        amountLabel={t('Requested amount')}
        isExpired={isExpired}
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
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {t('You can send up to {{amount}} over Lightning', {
                amount: format(canSend, native),
              })}
            </Alert.Title>
            <Alert.Description>{t('Open a channel to send more.')}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {isPartialAboveRequest && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('The partial amount is more than the amount to pay')}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}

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
              isDisabled={isPending}
            />
          )}
        />
      )}

      <ParameterList parameters={parameters} isDisabled={isPending}>
        {payAmount !== null && (
          <MaxFeeRow
            amount={payAmount}
            value={maxFee}
            asset={native}
            isDisabled={isPending}
            onChange={setMaxFee}
          />
        )}
      </ParameterList>

      {failure !== null && <MutationErrorAlert message={failure} />}
    </ActionPage>
  )
}
