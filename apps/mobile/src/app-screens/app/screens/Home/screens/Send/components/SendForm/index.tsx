import { zodResolver } from '@hookform/resolvers/zod'
import {
  formatUnits,
  type InspectTransferInput,
  parseUnits,
  type PortfolioAsset,
  type TransferReview,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, FieldError, InputGroup, Label, TextArea, TextField } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { parseRecipientAddress, walletMutations } from '@/api/modules/wallet'
import { useFormatUnits } from '@/app-screens/app/screens/Home/hooks/use-format-units'
import {
  isInsufficientFunds,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/screens/Send/hooks/use-send-error-message'
import { logger } from '@/core/logging'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { SendPage } from '../SendPage'
import { AssetField } from './components/AssetField'
import { QrScanButton } from './components/QrScanButton'

const log = logger.child({ module: 'send-form' })

// An address has no whitespace; the extension drops any that a paste brings along.
const withoutWhitespace = (text: string) => text.replace(/\s/gu, '')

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

type Props = {
  /** Native first, never empty. */
  assets: readonly [PortfolioAsset, ...PortfolioAsset[]]
  draft: SendDraft
  onInspected: (inspected: InspectedTransfer) => void
}

/** What to send, to whom and how much; Continue quotes it for the review. */
export function SendForm({ assets, draft, onInspected }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatUnits()
  const errorMessage = useSendErrorMessage()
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

    const recipientIssueOf = async (recipient: string) => {
      if (recipient === '') return t('Enter the recipient address.')

      try {
        const parsed = await parseRecipientAddress(recipient)

        if (parsed.status === 'invalid') return t('Enter a valid Liquid address.')
        if (parsed.status === 'wrong-network') return t('This address is for a different network.')

        return null
      } catch (error) {
        log.error('Checking the recipient address failed', error)

        return t("Couldn't check the address. Try again.")
      }
    }

    return valuesSchema.transform(async (values, ctx) => {
      const asset =
        assets.find(candidate => candidate.rawAssetId === values.rawAssetId) ?? assets[0]
      const amountIssue = amountIssueOf(values.amount, asset.decimals)
      const recipientIssue = await recipientIssueOf(values.recipient)

      if (amountIssue) ctx.addIssue({ code: 'custom', path: ['amount'], message: amountIssue })
      if (recipientIssue) {
        ctx.addIssue({ code: 'custom', path: ['recipient'], message: recipientIssue })
      }

      const amount = parseUnits(values.amount, asset.decimals)

      if (amountIssue || recipientIssue || amount === null) return z.NEVER

      return { asset, amount, recipientAddress: values.recipient }
    })
  }, [t, assets])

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

  const onSubmit = handleSubmit(async ({ asset: sentAsset, amount, recipientAddress }) => {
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
    <SendPage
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
      <Controller
        control={control}
        name='rawAssetId'
        render={({ field: { value, onChange } }) => (
          <AssetField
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

      <Controller
        control={control}
        name='recipient'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <TextField isDisabled={isBusy} isInvalid={!!error}>
            <View className='flex-row items-center justify-between gap-2'>
              <Label>{t('Recipient address')}</Label>
              <QrScanButton
                isDisabled={isBusy}
                onScan={scanned =>
                  setValue('recipient', withoutWhitespace(scanned), {
                    shouldDirty: true,
                    shouldTouch: true,
                    shouldValidate: true,
                  })
                }
              />
            </View>
            <TextArea
              ref={ref}
              value={value}
              onChangeText={text => onChange(withoutWhitespace(text))}
              onBlur={onBlur}
              placeholder={t('Liquid address')}
              autoCapitalize='none'
              autoCorrect={false}
              spellCheck={false}
              submitBehavior='blurAndSubmit'
              returnKeyType='done'
            />
            <FieldError>{error?.message}</FieldError>
          </TextField>
        )}
      />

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

      {failure !== null && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{failure}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}
    </SendPage>
  )
}
