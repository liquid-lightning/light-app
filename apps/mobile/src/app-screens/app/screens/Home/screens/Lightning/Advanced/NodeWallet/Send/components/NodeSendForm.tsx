import { zodResolver } from '@hookform/resolvers/zod'
import type { NodeSendInput, WithdrawReview } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { MsatAmountField } from '@/app-screens/app/screens/Home/components/MsatAmountField'
import { RecipientAddressField } from '@/app-screens/app/screens/Home/components/RecipientAddressField'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/hooks/use-read-msat-amount'
import { useReadRecipient } from '@/app-screens/app/screens/Home/hooks/use-read-recipient'
import { FeeBalanceRow } from '@/app-screens/app/screens/Home/screens/Lightning/components/FeeBalanceRow'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { familyUi } from '@/common/chain-families'
import { UiPage } from '@/ui/UiPage'

const valuesSchema = z.object({ address: z.string(), amount: z.string() })

/** The form as last submitted, to come back to from the review. */
export type NodeSendDraft = {
  values: z.input<typeof valuesSchema>
  /** Send max on the native asset: everything the node may spend. */
  sendAll: boolean
}

/** The send the form describes, without its fee rate and key (the review picks those). */
export type NodeSendMove = Pick<NodeSendInput, 'assetId' | 'address' | 'amount'>

type Props = {
  asset: LightningDisplayAsset
  review: WithdrawReview
  draft: NodeSendDraft
  onSubmitted: (submitted: { draft: NodeSendDraft; move: NodeSendMove }) => void
}

/** Where to and how much; Continue reviews it. */
export function NodeSendForm({ asset, review, draft, onSubmitted }: Props) {
  const { t } = useTranslation()
  const msat = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const lightningChain = useLightningRouteChain()
  const readRecipient = useReadRecipient()
  // Any edit of the amount clears it.
  const [sendAll, setSendAll] = useState(draft.sendAll)

  // An issued asset pays its fee from the fee balance, which must be above zero.
  const lacksFeeBalance = review.feeBalance !== null && BigInt(review.feeBalance) === 0n

  const formSchema = useMemo(
    () =>
      valuesSchema.transform(async (values, ctx) => {
        const amount = readAmount(values.amount, asset, { available: review.available })
        const recipient = await readRecipient(lightningChain, values.address)

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })
        }
        if ('issue' in recipient) {
          ctx.addIssue({ code: 'custom', path: ['address'], message: recipient.issue })
        }

        if (amount.issue !== null || 'issue' in recipient) return z.NEVER

        return {
          values,
          move: {
            assetId: asset.assetId,
            address: recipient.request.address,
            amount: sendAll && asset.isNative ? ({ all: true } as const) : amount.msat,
          } satisfies NodeSendMove,
        }
      }),
    [readAmount, readRecipient, lightningChain, asset, review.available, sendAll],
  )

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: draft.values,
  })

  const onSubmit = handleSubmit(({ values, move }) =>
    onSubmitted({ draft: { values, sendAll }, move }),
  )

  const fillMax = () => {
    setValue('amount', msat.toInputText(review.available, asset), {
      shouldDirty: true,
      shouldValidate: true,
    })
    setSendAll(asset.isNative)
  }

  return (
    <UiPage
      isKeyboardAware
      footer={
        <Button
          isDisabled={!isValid || isSubmitting || lacksFeeBalance}
          onPress={() => void onSubmit()}
        >
          {t('Continue')}
        </Button>
      }
    >
      <Controller
        control={control}
        name='address'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <RecipientAddressField
            ref={ref}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            onScan={scanned =>
              setValue('address', scanned, {
                shouldDirty: true,
                shouldTouch: true,
                shouldValidate: true,
              })
            }
            error={error?.message}
            label={t('Destination address')}
            placeholder={t('{{family}} address', {
              family: familyUi(lightningChain.chain.family).name,
            })}
            isDisabled={isSubmitting}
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
            asset={asset}
            availableText={t('Available: {{amount}}', {
              amount: msat.format(review.available, asset),
            })}
            onMax={fillMax}
            maxLabel={t('Send max')}
            isDisabled={isSubmitting}
          />
        )}
      />

      {!asset.isNative && <FeeBalanceRow />}
    </UiPage>
  )
}
