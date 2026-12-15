import { zodResolver } from '@hookform/resolvers/zod'
import {
  formatUnits,
  type InspectTransferInput,
  type PayableRequest,
  type PaymentInput,
  parseUnits,
  type PortfolioAsset,
  type TransferReview,
} from '@repo/wallet-core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Description, FieldError, InputGroup, Label, TextField } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningQueries } from '@/api/modules/lightning'
import { walletMutations } from '@/api/modules/wallet'
import { AssetPicker } from '@/app-screens/app/screens/Home/components/AssetPicker'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { RecipientAddressField } from '@/app-screens/app/screens/Home/components/RecipientAddressField'
import { useRecipientAddressIssue } from '@/app-screens/app/screens/Home/hooks/use-recipient-address-issue'
import {
  isInsufficientFunds,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { useLightning } from '@/common/Lightning/use-lightning'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { useFormatUnits } from '@/helpers/use-format-units'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

const valuesSchema = z.object({
  rawAssetId: z.string(),
  recipient: z.string(),
  amount: z.string(),
})

export type SendFormValues = z.input<typeof valuesSchema>

/** The form as last submitted, to come back to from the review. */
export type SendDraft = {
  values: SendFormValues
  /** Max on the native asset: send everything the fee leaves. */
  sendAll: boolean
}

export type InspectedTransfer = {
  draft: SendDraft
  asset: PortfolioAsset
  input: InspectTransferInput
  review: TransferReview
}

/** A Lightning request pasted or scanned into the recipient field. */
export type LightningRequestInput = { draft: SendDraft; request: PayableRequest }

type Props = {
  /** Native first, never empty. */
  assets: readonly [PortfolioAsset, ...PortfolioAsset[]]
  draft: SendDraft
  onInspected: (inspected: InspectedTransfer) => void
  onLightningRequest: (input: LightningRequestInput) => void
}

const isPayable = (input: PaymentInput | undefined): input is PayableRequest =>
  input?.kind === 'bolt11' || input?.kind === 'bolt12' || input?.kind === 'asset-invoice'

/**
 * What to send, to whom and how much; Continue quotes it for the review. With
 * Lightning on, the recipient may also be a Lightning request, which Continue
 * takes to its own review instead.
 */
export function SendForm({ assets, draft, onInspected, onLightningRequest }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const queryClient = useQueryClient()
  const isLightningOn = useLightning(scope).isEnabled
  const lightningErrors = useLightningErrorMessage()
  const formatAmount = useFormatUnits()
  const errorMessage = useSendErrorMessage()
  const recipientIssueOf = useRecipientAddressIssue()
  const inspect = useMutation(walletMutations.inspectTransfer())
  const estimateMax = useMutation(walletMutations.estimateMaxSend())
  // Cleared by any edit of the amount or the asset: the amount is then the user's again.
  const [sendAll, setSendAll] = useState(draft.sendAll)

  const formSchema = useMemo(() => {
    const amountIssueOf = (amount: string, decimals: number) => {
      if (amount.trim() === '') return t('Enter an amount.')

      const units = parseUnits(amount, decimals)

      if (units === null) {
        // Parsed with room for every digit, a well-formed amount has only too many decimals.
        return parseUnits(amount, amount.length) === null
          ? t('Enter a valid amount.')
          : t('This asset allows up to {{count}} decimal place.', { count: decimals })
      }

      return units === '0' ? t('Enter an amount greater than zero.') : null
    }

    // Why a Lightning read of the field is neither an address nor something to pay.
    const unpayableIssueOf = (
      input: Exclude<PaymentInput, PayableRequest | { kind: 'address' }>,
    ) => {
      switch (input.kind) {
        case 'wrong-network':
          return t('This is for a different network.')
        case 'unsupported':
          return input.what === 'lnurl'
            ? t("LNURL and Lightning addresses aren't supported.")
            : t('This is an invoice request. Ask for an invoice or an offer to pay.')
        case 'invalid':
          if (input.reason === 'unrecognized') {
            return t('Enter a valid Liquid address or Lightning invoice.')
          }

          return input.reason === 'bad-invoice'
            ? t("Can't decode this invoice.")
            : t("This asset invoice isn't valid.")
      }
    }

    // With Lightning on, the core reads the field: an address, or a Lightning
    // request the node decodes. The cache keeps each reading for the render.
    const recipientOf = async (
      recipient: string,
    ): Promise<{ address: string } | { request: PayableRequest } | { issue: string }> => {
      if (!isLightningOn || recipient === '') {
        const issue = await recipientIssueOf(recipient)

        return issue === null ? { address: recipient } : { issue }
      }

      try {
        const input = await queryClient.query(lightningQueries.paymentInput(scope, recipient))

        if (input.kind === 'address') return { address: input.address }
        if (isPayable(input)) return { request: input }

        return { issue: unpayableIssueOf(input) }
      } catch (error) {
        return { issue: lightningErrors.ofError(error, t("Couldn't read the invoice. Try again.")) }
      }
    }

    return valuesSchema.transform(async (values, ctx) => {
      const asset =
        assets.find(candidate => candidate.rawAssetId === values.rawAssetId) ?? assets[0]
      const recipient = await recipientOf(values.recipient)

      if ('issue' in recipient) {
        ctx.addIssue({ code: 'custom', path: ['recipient'], message: recipient.issue })
      }

      // A Lightning request carries its own amount and asset.
      if ('request' in recipient) return { rail: 'lightning' as const, request: recipient.request }

      const amountIssue = amountIssueOf(values.amount, asset.decimals)

      if (amountIssue) ctx.addIssue({ code: 'custom', path: ['amount'], message: amountIssue })

      const amount = parseUnits(values.amount, asset.decimals)

      if (amountIssue || 'issue' in recipient || amount === null) return z.NEVER

      return { rail: 'chain' as const, asset, amount, recipientAddress: recipient.address }
    })
  }, [t, assets, isLightningOn, queryClient, scope, lightningErrors, recipientIssueOf])

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    trigger,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: draft.values,
  })

  const [rawAssetId, recipient] = useWatch({ control, name: ['rawAssetId', 'recipient'] })
  const asset = assets.find(candidate => candidate.rawAssetId === rawAssetId) ?? assets[0]
  // The validation reads the field; this only follows that reading in the cache.
  const paymentInput = useQuery({
    ...lightningQueries.paymentInput(scope, recipient),
    enabled: false,
  })
  const isLightningRequest = isLightningOn && isPayable(paymentInput.data)

  const isPending = isSubmitting || inspect.isPending
  const isBusy = isPending || estimateMax.isPending
  // Only the latest call's failure shows: each call clears the other's. Missing
  // funds belong to the amount field, so they show there instead.
  const failure = (() => {
    if (inspect.error && !isInsufficientFunds(inspect.error)) {
      return errorMessage('inspect', inspect.error)
    }
    if (estimateMax.error && !isInsufficientFunds(estimateMax.error)) {
      return errorMessage('max', estimateMax.error)
    }

    return null
  })()

  const showAmountShortfall = (operation: 'inspect' | 'max', error: unknown) => {
    if (isInsufficientFunds(error)) {
      setError('amount', { type: 'funds', message: errorMessage(operation, error) })
    }
  }

  const onSubmit = handleSubmit(async parsed => {
    if (parsed.rail === 'lightning') {
      onLightningRequest({ draft: { values: getValues(), sendAll }, request: parsed.request })

      return
    }

    const { asset: sentAsset, amount, recipientAddress } = parsed
    const input: InspectTransferInput = {
      amount,
      rawAssetId: sentAsset.rawAssetId,
      recipientAddress,
      ...(sendAll && sentAsset.isNative ? { sendAll: true } : {}),
    }

    estimateMax.reset()
    try {
      const review = await inspect.mutateAsync(input)

      onInspected({ draft: { values: getValues(), sendAll }, asset: sentAsset, input, review })
    } catch (error) {
      // The mutation's error state carries every other failure to the alert.
      showAmountShortfall('inspect', error)
    }
  })

  // A token's maximum is its balance; the native asset also pays the fee, which
  // depends on the recipient, so the core works it out.
  const fillMax = async () => {
    if (!asset.isNative) {
      setValue('amount', formatUnits(asset.amountSats, asset.decimals), {
        shouldDirty: true,
        shouldValidate: true,
      })
      setSendAll(false)

      return
    }

    if (!(await trigger('recipient'))) return

    inspect.reset()
    estimateMax.mutate(
      { rawAssetId: asset.rawAssetId, recipientAddress: getValues('recipient') },
      {
        onSuccess: ({ maxAmount }) => {
          setValue('amount', formatUnits(maxAmount, asset.decimals), {
            shouldDirty: true,
            shouldValidate: true,
          })
          setSendAll(true)
        },
        onError: error => showAmountShortfall('max', error),
      },
    )
  }

  return (
    <PageFrame
      footer={
        <UiButtonPending
          isPending={isPending}
          isDisabled={!isValid || isBusy}
          onPress={() => void onSubmit()}
        >
          {isPending ? t('Checking…') : t('Continue')}
        </UiButtonPending>
      }
    >
      {!isLightningRequest && (
        <Controller
          control={control}
          name='rawAssetId'
          render={({ field: { value, onChange } }) => (
            <AssetPicker
              assets={assets}
              value={value}
              isDisabled={isBusy}
              onChange={next => {
                onChange(next)
                setSendAll(false)
                // The decimals the amount is read at come with the asset.
                if (getValues('amount') !== '') void trigger('amount')
              }}
            />
          )}
        />
      )}

      <Controller
        control={control}
        name='recipient'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <RecipientAddressField
            ref={ref}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            onScan={scanned =>
              setValue('recipient', scanned, {
                shouldDirty: true,
                shouldTouch: true,
                shouldValidate: true,
              })
            }
            error={error?.message}
            label={isLightningOn ? t('Recipient') : t('Recipient address')}
            placeholder={
              isLightningOn ? t('Liquid address or Lightning invoice') : t('Liquid address')
            }
            isDisabled={isBusy}
          >
            {isLightningOn && paymentInput.isFetching && (
              <Description>{t('Decoding…')}</Description>
            )}
            {isLightningRequest && <Description>{t('A Lightning payment')}</Description>}
          </RecipientAddressField>
        )}
      />

      {!isLightningRequest && (
        <Controller
          control={control}
          name='amount'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isDisabled={isBusy} isInvalid={!!error}>
              <View className='flex-row items-center justify-between gap-2'>
                <Label>{t('Amount')}</Label>
                <View className='shrink flex-row items-center gap-1'>
                  <UiText variant='caption1' className='text-muted shrink' numberOfLines={1}>
                    {t('Balance: {{amount}}', {
                      amount: formatAmount(asset.amountSats, asset.decimals),
                    })}
                  </UiText>
                  <Button
                    variant='ghost'
                    size='sm'
                    isDisabled={isBusy || (asset.isNative && recipient === '')}
                    onPress={() => void fillMax()}
                  >
                    <Button.Label>{estimateMax.isPending ? t('Max…') : t('Max')}</Button.Label>
                  </Button>
                </View>
              </View>
              <InputGroup>
                <InputGroup.Input
                  ref={ref}
                  value={value}
                  // Amounts are kept with a `.`, whatever separator the keyboard offers.
                  onChangeText={text => {
                    onChange(text.replace(/,/gu, '.'))
                    setSendAll(false)
                  }}
                  onBlur={onBlur}
                  placeholder='0.0'
                  keyboardType='decimal-pad'
                />
                <InputGroup.Suffix isDecorative>
                  <UiText variant='body-medium' className='text-muted'>
                    {asset.symbol}
                  </UiText>
                </InputGroup.Suffix>
              </InputGroup>
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />
      )}

      {failure !== null && <MutationErrorAlert message={failure} />}
    </PageFrame>
  )
}
