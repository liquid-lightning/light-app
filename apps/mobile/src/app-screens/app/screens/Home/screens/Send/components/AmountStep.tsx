import { zodResolver } from '@hookform/resolvers/zod'
import {
  type InspectTransferInput,
  MSAT_PER_BASE_UNIT,
  type TransferReview,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Link, Stack } from 'expo-router'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import { AssetLabel } from '@/app-screens/app/screens/Home/components/AssetLabel'
import { AvailableAmount } from '@/app-screens/app/screens/Home/components/AvailableAmount'
import { displayAssetOf } from '@/app-screens/app/screens/Home/holdings'
import {
  isFeeShortage,
  isInsufficientFunds,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { ADDRESS_EDGE } from '@/common/AddressText'
import { familyUi } from '@/common/chain-families'
import { baseUnitsToMsat } from '@/common/lightning/msat-units'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'
import { UiText } from '@/ui/UiText'

import type { ChainTarget } from '../chain-target'

export type AmountDraft = {
  /** In base units; none until typed. */
  amount: string | undefined
  /** Max on the native asset: send everything the fee leaves. */
  sendAll: boolean
}

type Props = {
  target: ChainTarget
  draft: AmountDraft
  /** Back to the recipient. */
  onBack: () => void
  onInspected: (input: InspectTransferInput, review: TransferReview) => void
}

/** How much goes to the address; Continue quotes it for the review. */
export function AmountStep({ target, draft, onBack, onInspected }: Props) {
  const { t } = useTranslation()
  const { asset, address, feeAsset, holding, scopedChain } = target
  const { chain, scope } = scopedChain
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useSendErrorMessage()
  const inspect = useMutation(walletMutations.inspectTransfer())
  const estimateMax = useMutation(walletMutations.estimateMaxSend())
  // Cleared by any edit of the amount: the amount is then the user's again.
  const [sendAll, setSendAll] = useState(draft.sendAll)
  const display = displayAssetOf(holding)
  const isBusy = inspect.isPending || estimateMax.isPending

  useStepBack({ onBack: inspect.isPending ? null : onBack })

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string() }).transform((values, ctx) => {
        const fail = (message: string) => {
          ctx.addIssue({ code: 'custom', path: ['amount'], message })

          return z.NEVER
        }
        const amount = readAmount(values.amount, display)

        if (amount.issue !== null) return fail(amount.issue)
        if (BigInt(amount.msat) > BigInt(baseUnitsToMsat(asset.amount))) {
          return fail(t('Not enough funds to cover the amount and the network fee.'))
        }

        return (BigInt(amount.msat) / MSAT_PER_BASE_UNIT).toString()
      }),
    [readAmount, display, asset.amount, t],
  )

  const {
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      amount: draft.amount === undefined ? '' : toInputText(baseUnitsToMsat(draft.amount), display),
    },
  })

  // Only the latest call's failure counts: each call clears the other's.
  const failure = inspect.error ?? estimateMax.error
  const isFeeShort = isFeeShortage(failure, asset)

  // What is short of the token itself belongs to the amount.
  const showShortfall = (error: unknown) => {
    if (isInsufficientFunds(error) && !isFeeShortage(error, asset)) {
      setError('amount', { type: 'funds', message: errorMessage('inspect', error) })
    }
  }

  const onSubmit = handleSubmit(async amount => {
    const input: InspectTransferInput = {
      amount,
      assetId: asset.assetId,
      recipientAddress: address,
      ...(sendAll && asset.isNative ? { sendAll: true } : {}),
    }

    estimateMax.reset()
    try {
      onInspected(input, await inspect.mutateAsync({ scope, input }))
    } catch (error) {
      // The mutation's error state carries every other failure to the alert.
      showShortfall(error)
    }
  })

  const fill = (amount: string) =>
    setValue('amount', toInputText(baseUnitsToMsat(amount), display), {
      shouldDirty: true,
      shouldValidate: true,
    })

  // A token's maximum is its balance; the native asset also pays the fee, so the core works it out.
  const fillMax = () => {
    if (!asset.isNative) {
      fill(asset.amount)

      return
    }

    inspect.reset()
    estimateMax.mutate(
      { scope, input: { assetId: asset.assetId, recipientAddress: address } },
      {
        onSuccess: ({ maxAmount }) => {
          fill(maxAmount)
          setSendAll(true)
        },
        onError: showShortfall,
      },
    )
  }

  const elsewhere = (BigInt(holding.total) - BigInt(asset.amount)).toString()

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Send {{symbol}}', { symbol: asset.symbol }),
          gestureEnabled: false,
          headerBackVisible: true,
        }}
      />
      <Controller
        control={control}
        name='amount'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <AmountEntry
            asset={display}
            header={
              <ListGroup>
                <ListGroup.Item>
                  <ListGroup.ItemPrefix>
                    <UiDebossIcon icon={familyUi(chain.family).Icon} />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle numberOfLines={1}>
                      {shortId(address, ADDRESS_EDGE)}
                    </ListGroup.ItemTitle>
                    <ListGroup.ItemDescription>
                      {t('{{family}} address', { family: familyUi(chain.family).name })}
                    </ListGroup.ItemDescription>
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix>
                    <UiLinkButtonAccent
                      size='sm'
                      hitSlop={12}
                      isDisabled={inspect.isPending}
                      onPress={onBack}
                    >
                      {t('Change')}
                    </UiLinkButtonAccent>
                  </ListGroup.ItemSuffix>
                </ListGroup.Item>
              </ListGroup>
            }
            assetSlot={<AssetLabel asset={display} />}
            availableSlot={
              <AvailableAmount
                label={t('Available')}
                amount={format(baseUnitsToMsat(asset.amount), display, { bare: true })}
                isMaxPending={estimateMax.isPending}
                isDisabled={isBusy}
                {...(asset.amount !== '0' && { onMax: fillMax })}
              />
            }
            value={value}
            onChange={text => {
              onChange(text)
              setSendAll(false)
            }}
            onBlur={onBlur}
            inputRef={ref}
            // An empty field has nothing wrong in it yet.
            error={value === '' ? undefined : error?.message}
            submitLabel={t('Continue')}
            pendingLabel={t('Checking…')}
            onSubmit={() => void onSubmit()}
            isPending={inspect.isPending}
            isSubmitDisabled={!isValid || isBusy}
          >
            {elsewhere !== '0' && (
              <UiText variant='body-small' className='text-muted'>
                {t('Your other {{amount}} are in Lightning.', {
                  amount: format(baseUnitsToMsat(elsewhere), display),
                })}
              </UiText>
            )}
            {isFeeShort && (
              <Alert status='danger'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>
                    {t('Not enough {{symbol}} to pay the network fee', {
                      symbol: feeAsset.symbol,
                    })}
                  </Alert.Title>
                  <Alert.Description>
                    {t('Add {{symbol}} to this wallet and try again.', {
                      symbol: feeAsset.symbol,
                    })}
                  </Alert.Description>
                  <Link
                    href={{ pathname: '/receive', params: { assetId: feeAsset.assetId } }}
                    asChild
                  >
                    <Button size='sm' className='mt-2 self-start'>
                      {t('Receive {{symbol}}', { symbol: feeAsset.symbol })}
                    </Button>
                  </Link>
                </Alert.Content>
              </Alert>
            )}
            {failure !== null && !isInsufficientFunds(failure) && (
              <MutationErrorAlert
                message={errorMessage(inspect.error ? 'inspect' : 'max', failure)}
              />
            )}
          </AmountEntry>
        )}
      />
    </>
  )
}
