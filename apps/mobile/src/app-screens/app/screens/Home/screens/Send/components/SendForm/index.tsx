import { zodResolver } from '@hookform/resolvers/zod'
import {
  type ChainId,
  formatUnits,
  type Holding,
  type InspectTransferInput,
  type PayableRequest,
  type PaymentInput,
  parseUnits,
  type PortfolioAsset,
  type TransferReview,
} from '@repo/wallet-core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Description } from 'heroui-native'
import { useCallback, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { lightningQueries } from '@/api/modules/lightning'
import {
  type ScopedChain,
  useWalletSelection,
  walletMutations,
  walletQueries,
} from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { AmountField } from '@/app-screens/app/screens/Home/components/AmountField'
import { AssetPicker } from '@/app-screens/app/screens/Home/components/AssetPicker'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import { RecipientAddressField } from '@/app-screens/app/screens/Home/components/RecipientAddressField'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useReadRecipient } from '@/app-screens/app/screens/Home/hooks/use-read-recipient'
import {
  isInsufficientFunds,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { familyUi } from '@/common/chain-families'
import { useFormatUnits } from '@/common/use-format-units'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'

const valuesSchema = z.object({
  assetId: z.string(),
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
  /** The native asset of the asset's network: what the fee is paid in. */
  feeAsset: PortfolioAsset
  /** The asset's network, with the account. */
  scopedChain: ScopedChain
  input: InspectTransferInput
  review: TransferReview
}

/** A Lightning request pasted or scanned into the recipient field, on the asset's network. */
export type LightningRequestInput = {
  draft: SendDraft
  request: PayableRequest
  lightningChain: ScopedChain
}

type Props = {
  /** The account's holdings, each network's native asset first; never empty. */
  assets: readonly [Holding, ...Holding[]]
  draft: SendDraft
  onInspected: (inspected: InspectedTransfer) => void
  onLightningRequest: (input: LightningRequestInput) => void
}

const isPayable = (input: PaymentInput | undefined): input is PayableRequest =>
  input?.kind === 'bolt11' || input?.kind === 'bolt12' || input?.kind === 'asset-invoice'

/**
 * What to send, to whom and how much; Continue quotes it for the review. The
 * asset's network names the family the recipient is read by; a pasted or
 * scanned payment URI picks its asset and amount. With Lightning on the
 * asset's network, the recipient may also be a Lightning request, which
 * Continue takes to its own review instead. A holding the wallet itself does
 * not hold (only another source does) goes out to a Lightning request only.
 */
export function SendForm({ assets, draft, onInspected, onLightningRequest }: Props) {
  const { t } = useTranslation()
  const { selected } = useWalletSelection()
  const queryClient = useQueryClient()
  const lightningErrors = useLightningErrorMessage()
  const formatAmount = useFormatUnits()
  const errorMessage = useSendErrorMessage()
  const readRecipient = useReadRecipient()
  const inspect = useMutation(walletMutations.inspectTransfer())
  const estimateMax = useMutation(walletMutations.estimateMaxSend())
  // Cleared by any edit of the amount or the asset: the amount is then the user's again.
  const [sendAll, setSendAll] = useState(draft.sendAll)

  // Every holding is of a selected network: the account's on its chain.
  const scopedChainOf = useCallback(
    (chainId: ChainId) => {
      const scopedChain = selected.find(({ chain }) => chain.id === chainId)

      if (!scopedChain) throw new Error('Send lists the holdings of the selected networks only')

      return scopedChain
    },
    [selected],
  )
  // The wallet's native asset of the network: what an on-chain fee is paid in.
  const nativeAssetOf = (chainId: ChainId) => {
    const native = assets.find(holding => holding.isNative && holding.chainId === chainId)

    return native && positionOf(native, 'onchain')?.asset
  }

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
      scopedChain: ScopedChain,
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
            return t('Enter a valid {{family}} address or Lightning invoice.', {
              family: familyUi(scopedChain.chain.family).name,
            })
          }

          return input.reason === 'bad-invoice'
            ? t("Can't decode this invoice.")
            : t("This asset invoice isn't valid.")
      }
    }

    // Whether the account enabled Lightning on the network, as `useLightning` reads it.
    const isLightningOnFor = async ({ scope }: ScopedChain) => {
      const availability = await queryClient.query(lightningQueries.availability(scope))

      if (!availability.available) return false

      return (await queryClient.query(lightningQueries.status(scope, 'passive'))).state !== 'off'
    }

    // The asset's family reads the field: an address or a payment URI. With
    // Lightning on the asset's network, its node first decodes a Lightning
    // request; what it says of anything else counts only when the family
    // cannot read it either. The cache keeps each reading for the render.
    const recipientOf = async (
      recipient: string,
      scopedChain: ScopedChain,
    ): Promise<{ address: string } | { request: PayableRequest } | { issue: string }> => {
      let lightningIssue: string | null = null

      if (recipient !== '' && (await isLightningOnFor(scopedChain))) {
        try {
          const input = await queryClient.query(
            lightningQueries.paymentInput(scopedChain.scope, recipient),
          )

          if (isPayable(input)) return { request: input }
          if (input.kind !== 'address') lightningIssue = unpayableIssueOf(input, scopedChain)
        } catch (error) {
          lightningIssue = lightningErrors.ofError(
            error,
            t("Couldn't read the invoice. Try again."),
          )
        }
      }

      const reading = await readRecipient(scopedChain, recipient)

      if ('request' in reading) return { address: reading.request.address }

      return { issue: lightningIssue ?? reading.issue }
    }

    return valuesSchema.transform(async (values, ctx) => {
      const holding = assets.find(candidate => candidate.assetId === values.assetId) ?? assets[0]
      const assetChain = scopedChainOf(holding.chainId)
      const recipient = await recipientOf(values.recipient, assetChain)

      if ('issue' in recipient) {
        ctx.addIssue({ code: 'custom', path: ['recipient'], message: recipient.issue })
      }

      // A Lightning request carries its own amount and asset.
      if ('request' in recipient) {
        return {
          rail: 'lightning' as const,
          request: recipient.request,
          lightningChain: assetChain,
        }
      }

      // An address takes what the wallet itself holds.
      const onchain = positionOf(holding, 'onchain')

      if (!onchain) {
        if (!('issue' in recipient)) {
          ctx.addIssue({
            code: 'custom',
            path: ['recipient'],
            message: t('{{symbol}} is only on Lightning. Enter a Lightning invoice.', {
              symbol: holding.symbol,
            }),
          })
        }

        return z.NEVER
      }

      const { asset } = onchain
      const amountIssue = amountIssueOf(values.amount, asset.decimals)

      if (amountIssue) ctx.addIssue({ code: 'custom', path: ['amount'], message: amountIssue })

      const amount = parseUnits(values.amount, asset.decimals)

      if (amountIssue || 'issue' in recipient || amount === null) return z.NEVER

      return { rail: 'chain' as const, asset, amount, recipientAddress: recipient.address }
    })
  }, [t, assets, scopedChainOf, queryClient, lightningErrors, readRecipient])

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

  const [assetId, recipient] = useWatch({ control, name: ['assetId', 'recipient'] })
  const holding = assets.find(candidate => candidate.assetId === assetId) ?? assets[0]
  const onchain = positionOf(holding, 'onchain')
  const scopedChain = scopedChainOf(holding.chainId)
  const familyName = familyUi(scopedChain.chain.family).name
  const isLightningOn = useLightning(scopedChain.scope).isEnabled
  // The validation reads the field; this only follows that reading in the cache.
  const paymentInput = useQuery({
    ...lightningQueries.paymentInput(scopedChain.scope, recipient),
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

  // A pasted or scanned payment URI of the asset's network names its asset and
  // amount. The validation reads the field, and shows a failed read; this
  // follows its reading in the cache once the field is checked.
  const prefillFrom = async (text: string) => {
    await trigger('recipient')

    const parsed = queryClient.getQueryData(
      walletQueries.paymentInput(scopedChain.scope, text).queryKey,
    )

    if (parsed?.status !== 'valid') return

    const { request } = parsed

    if (request.assetId === undefined && request.amount === undefined) return
    // The user edited the field since.
    if (getValues('recipient') !== text) return

    const target =
      request.assetId === undefined
        ? holding
        : assets.find(candidate => candidate.assetId === request.assetId)

    if (!target) return

    setValue('assetId', target.assetId, { shouldDirty: true })
    if (request.amount !== undefined) {
      setValue('amount', formatUnits(request.amount, target.decimals), { shouldDirty: true })
    }
    setSendAll(false)
    void trigger()
  }

  const onSubmit = handleSubmit(async parsed => {
    if (parsed.rail === 'lightning') {
      onLightningRequest({
        draft: { values: getValues(), sendAll },
        request: parsed.request,
        lightningChain: parsed.lightningChain,
      })

      return
    }

    const { asset: sentAsset, amount, recipientAddress } = parsed
    // The validated holding is the one the form shows, on `scopedChain`.
    const feeAsset = nativeAssetOf(scopedChain.chain.id)
    const input: InspectTransferInput = {
      amount,
      assetId: sentAsset.assetId,
      recipientAddress,
      ...(sendAll && sentAsset.isNative ? { sendAll: true } : {}),
    }

    if (!feeAsset) throw new Error('A synced network lists its native asset')

    estimateMax.reset()
    try {
      const review = await inspect.mutateAsync({ scope: scopedChain.scope, input })

      onInspected({
        draft: { values: getValues(), sendAll },
        asset: sentAsset,
        feeAsset,
        scopedChain,
        input,
        review,
      })
    } catch (error) {
      // The mutation's error state carries every other failure to the alert.
      showAmountShortfall('inspect', error)
    }
  })

  // A token's maximum is its balance; the native asset also pays the fee, which
  // depends on the recipient, so the core works it out.
  const fillMax = async (asset: PortfolioAsset) => {
    if (!asset.isNative) {
      setValue('amount', formatUnits(asset.amount, asset.decimals), {
        shouldDirty: true,
        shouldValidate: true,
      })
      setSendAll(false)

      return
    }

    if (!(await trigger('recipient'))) return

    const reading = await readRecipient(scopedChain, getValues('recipient'))

    if ('issue' in reading) return

    inspect.reset()
    estimateMax.mutate(
      {
        scope: scopedChain.scope,
        input: { assetId: asset.assetId, recipientAddress: reading.request.address },
      },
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
    <UiPage
      isKeyboardAware
      footer={
        <UiButtonPending
          isPending={isPending}
          pendingLabel={t('Checking…')}
          isDisabled={!isValid || isBusy}
          onPress={() => void onSubmit()}
        >
          {t('Continue')}
        </UiButtonPending>
      }
    >
      {!isLightningRequest && (
        <Controller
          control={control}
          name='assetId'
          render={({ field: { value, onChange } }) => (
            <AssetPicker
              assets={assets}
              idOf={candidate => candidate.assetId}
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
            onChange={text => {
              onChange(text)
              void prefillFrom(text)
            }}
            onBlur={onBlur}
            onScan={scanned => {
              setValue('recipient', scanned, {
                shouldDirty: true,
                shouldTouch: true,
                shouldValidate: true,
              })
              void prefillFrom(scanned)
            }}
            error={error?.message}
            label={isLightningOn ? t('Recipient') : t('Recipient address')}
            placeholder={(() => {
              if (!onchain) return t('Lightning invoice')
              if (isLightningOn) {
                return t('{{family}} address or Lightning invoice', { family: familyName })
              }

              return t('{{family}} address', { family: familyName })
            })()}
            isDisabled={isBusy}
          >
            {isLightningOn && paymentInput.isFetching && (
              <Description>{t('Decoding…')}</Description>
            )}
            {isLightningRequest && <Description>{t('A Lightning payment')}</Description>}
          </RecipientAddressField>
        )}
      />

      {/* A Lightning request carries its own amount. */}
      {!isLightningRequest && onchain && (
        <Controller
          control={control}
          name='amount'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <AmountField
              ref={ref}
              value={value}
              onChange={text => {
                onChange(text)
                setSendAll(false)
              }}
              onBlur={onBlur}
              error={error?.message}
              unit={onchain.asset.symbol}
              hasDecimals
              placeholder='0.0'
              availableText={t('Balance: {{amount}}', {
                amount: formatAmount(onchain.amount, onchain.asset.decimals),
              })}
              onMax={() => void fillMax(onchain.asset)}
              isMaxPending={estimateMax.isPending}
              isMaxDisabled={onchain.asset.isNative && recipient === ''}
              isDisabled={isBusy}
            />
          )}
        />
      )}

      {failure !== null && <MutationErrorAlert message={failure} />}
    </UiPage>
  )
}
