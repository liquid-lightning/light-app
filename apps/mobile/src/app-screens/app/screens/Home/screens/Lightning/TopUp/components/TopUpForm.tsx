import { zodResolver } from '@hookform/resolvers/zod'
import { isLightningError, type TopUpInput, type TransferReview } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { lightningMutations } from '@/api/modules/lightning'
import { AssetPicker } from '@/app-screens/app/screens/Home/components/AssetPicker'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import {
  isInsufficientFunds,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { MsatAmountField } from '@/app-screens/app/screens/Home/lightning/components/MsatAmountField'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/lightning/hooks/use-read-msat-amount'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

const valuesSchema = z.object({ rawAssetId: z.string(), amount: z.string() })

/** The form as last submitted, to come back to from the review. */
export type TopUpDraft = {
  values: z.input<typeof valuesSchema>
  /** Max on the native asset: the wallet's send-all. */
  sendAll: boolean
}

/** An asset the wallet can move to the node, with what the wallet holds of it in msat. */
export type TopUpAsset = { asset: LightningDisplayAsset; walletMsat: string }

export type InspectedTopUp = {
  draft: TopUpDraft
  asset: LightningDisplayAsset
  input: Pick<TopUpInput, 'rawAssetId' | 'amount'>
  review: TransferReview
}

type Props = {
  /** Native first, never empty. */
  assets: TopUpAsset[]
  draft: TopUpDraft
  onInspected: (inspected: InspectedTopUp) => void
}

/** Which asset and how much of the wallet goes to the node; Continue quotes it. */
export function TopUpForm({ assets, draft, onInspected }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const lightningErrorMessage = useLightningErrorMessage()
  const sendErrorMessage = useSendErrorMessage()
  const inspect = useMutation(lightningMutations.inspectTopUp(scope))
  // Cleared by any edit of the amount or the asset: the amount is then the user's again.
  const [sendAll, setSendAll] = useState(draft.sendAll)

  const formSchema = useMemo(
    () =>
      valuesSchema.transform((values, ctx) => {
        const chosen =
          assets.find(candidate => candidate.asset.rawAssetId === values.rawAssetId) ?? assets[0]

        // The wallet's send-all drains the native asset only, its fee included.
        if (sendAll && chosen.asset.isNative)
          return { asset: chosen.asset, amount: { all: true } as const }

        const amount = readAmount(values.amount, chosen.asset, { available: chosen.walletMsat })

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })

          return z.NEVER
        }

        return { asset: chosen.asset, amount: amount.msat }
      }),
    [assets, sendAll, readAmount],
  )

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    trigger,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: draft.values,
  })

  const rawAssetId = useWatch({ control, name: 'rawAssetId' })
  const chosen = assets.find(candidate => candidate.asset.rawAssetId === rawAssetId) ?? assets[0]
  const isPending = isSubmitting || inspect.isPending
  // Missing funds belong to the amount field, so they show there instead.
  const failure = (() => {
    if (!inspect.error || isInsufficientFunds(inspect.error)) return null
    if (isLightningError(inspect.error)) {
      return lightningErrorMessage.ofError(
        inspect.error,
        t("Couldn't check the top-up. Try again."),
      )
    }

    return sendErrorMessage('inspect', inspect.error)
  })()

  const onSubmit = handleSubmit(async ({ asset, amount }) => {
    const input = { rawAssetId: asset.rawAssetId, amount }

    try {
      const review = await inspect.mutateAsync(input)

      onInspected({ draft: { values: getValues(), sendAll }, asset, input, review })
    } catch (error) {
      if (isInsufficientFunds(error)) {
        setError('amount', { type: 'funds', message: sendErrorMessage('inspect', error) })
      }
    }
  })

  return (
    <PageFrame
      footer={
        <UiButtonPending
          isPending={isPending}
          isDisabled={isPending}
          onPress={() => void onSubmit()}
        >
          {isPending ? t('Checking…') : t('Continue')}
        </UiButtonPending>
      }
    >
      <UiText variant='body-medium' className='text-muted'>
        {t(
          'Moves funds from your wallet to your Lightning node, where you can open a channel with them.',
        )}
      </UiText>

      <Controller
        control={control}
        name='rawAssetId'
        render={({ field: { value, onChange } }) => (
          <AssetPicker
            assets={assets.map(candidate => candidate.asset)}
            value={value}
            isDisabled={isPending}
            onChange={next => {
              onChange(next)
              setSendAll(false)
              if (getValues('amount') !== '') void trigger('amount')
            }}
          />
        )}
      />

      <Controller
        control={control}
        name='amount'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <MsatAmountField
            ref={ref}
            value={value}
            onChange={text => {
              onChange(text)
              setSendAll(false)
            }}
            onBlur={onBlur}
            error={error?.message}
            asset={chosen.asset}
            availableText={t('Balance: {{amount}}', {
              amount: format(chosen.walletMsat, chosen.asset),
            })}
            // An issued asset's maximum is its balance; the native asset's is the
            // wallet's send-all, whose fee comes out of it (the review shows what it moves).
            onMax={() => {
              setValue('amount', toInputText(chosen.walletMsat, chosen.asset), {
                shouldDirty: true,
                shouldValidate: true,
              })
              setSendAll(chosen.asset.isNative)
            }}
            isDisabled={isPending}
          />
        )}
      />

      {failure !== null && <MutationErrorAlert message={failure} />}
    </PageFrame>
  )
}
