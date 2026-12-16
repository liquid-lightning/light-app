import { zodResolver } from '@hookform/resolvers/zod'
import type { InspectWithdrawInput, WithdrawReview } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { lightningMutations } from '@/api/modules/lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { AssetPicker } from '@/app-screens/app/screens/Home/components/AssetPicker'
import { MsatAmountField } from '@/app-screens/app/screens/Home/components/MsatAmountField'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import type { LightningAssetBalance } from '@/app-screens/app/screens/Home/hooks/use-lightning-balances'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/hooks/use-read-msat-amount'
import { FeeBalanceRow } from '@/app-screens/app/screens/Home/screens/Lightning/components/FeeBalanceRow'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

const valuesSchema = z.object({ assetId: z.string(), amount: z.string() })

type WithdrawFormValues = z.input<typeof valuesSchema>

/** The form as last submitted, to come back to from the review. */
export type WithdrawDraft = {
  values: WithdrawFormValues
  /** Max: everything the node can send of the asset. */
  sendAll: boolean
}

export type InspectedWithdrawal = {
  draft: WithdrawDraft
  row: LightningAssetBalance
  input: InspectWithdrawInput
  review: WithdrawReview
}

type Props = {
  /** Native first, never empty. */
  rows: LightningAssetBalance[]
  draft: WithdrawDraft
  onInspected: (inspected: InspectedWithdrawal) => void
}

/** Which asset and how much of the node's on-chain funds go back to the wallet. */
export function WithdrawForm({ rows, draft, onInspected }: Props) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const inspect = useMutation(lightningMutations.inspectWithdraw(scope))
  // Cleared by any edit of the amount or the asset: the amount is then the user's again.
  const [sendAll, setSendAll] = useState(draft.sendAll)

  const formSchema = useMemo(
    () =>
      valuesSchema.transform((values, ctx) => {
        const row = rows.find(candidate => candidate.assetId === values.assetId) ?? rows[0]

        if (sendAll) return { row, amount: { all: true } as const }

        const amount = readAmount(values.amount, row.asset, { available: row.onNode })

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })

          return z.NEVER
        }

        return { row, amount: amount.msat }
      }),
    [rows, sendAll, readAmount],
  )

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    trigger,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: draft.values,
  })

  const assetId = useWatch({ control, name: 'assetId' })
  const row = rows.find(candidate => candidate.assetId === assetId) ?? rows[0]
  const isPending = isSubmitting || inspect.isPending

  const onSubmit = handleSubmit(async ({ row: submittedRow, amount }) => {
    const input: InspectWithdrawInput = { assetId: submittedRow.assetId, amount }

    try {
      const review = await inspect.mutateAsync(input)

      onInspected({ draft: { values: getValues(), sendAll }, row: submittedRow, input, review })
    } catch {
      // The mutation's error state carries the failure to the alert.
    }
  })

  // light-app's "Send max" withdraws everything (`all`); the review says what that leaves behind.
  const fillMax = () => {
    setValue('amount', toInputText(row.onNode, row.asset), {
      shouldDirty: true,
      shouldValidate: true,
    })
    setSendAll(true)
  }

  return (
    <UiPage
      isKeyboardAware
      footer={
        <UiButtonPending
          isPending={isPending}
          pendingLabel={t('Checking…')}
          onPress={() => void onSubmit()}
        >
          {t('Continue')}
        </UiButtonPending>
      }
    >
      <UiText variant='body-medium' className='text-muted'>
        {t(
          'Moves funds your node holds on chain back to your wallet. Funds in a channel come back once you close it.',
        )}
      </UiText>

      <Controller
        control={control}
        name='assetId'
        render={({ field: { value, onChange } }) => (
          <AssetPicker
            assets={rows.map(candidate => candidate.asset)}
            idOf={asset => asset.assetId}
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
            asset={row.asset}
            availableText={t('On node: {{amount}}', { amount: format(row.onNode, row.asset) })}
            onMax={fillMax}
            isDisabled={isPending}
          />
        )}
      />

      {!row.asset.isNative && <FeeBalanceRow />}

      {inspect.error && (
        <MutationErrorAlert
          message={errorMessage.ofError(
            inspect.error,
            t("Couldn't check the withdrawal. Try again."),
          )}
        />
      )}
    </UiPage>
  )
}
