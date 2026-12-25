import { zodResolver } from '@hookform/resolvers/zod'
import type { Msat, PayableRequest } from '@repo/wallet-core'
import { type Href } from 'expo-router'
import { ZapIcon } from 'lucide-react-native'
import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { AssetLabel } from '@/app-screens/app/components/AssetLabel'
import { AvailableAmount } from '@/app-screens/app/components/AvailableAmount'
import { SendLimitAlert } from '@/app-screens/app/components/SendLimitAlert'
import { TargetCard } from '@/app-screens/app/components/TargetCard'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'

type Props = {
  request: Extract<PayableRequest, { kind: 'bolt11' | 'bolt12' }>
  native: LightningDisplayAsset
  /** The most the channels can send; undefined until read. */
  canSend: Msat | undefined
  /** As typed before, when the person comes back to change it. */
  amount: Msat | null
  openChannelHref?: Href
  /** Back to the request. */
  onBack: () => void
  onSubmit: (amount: Msat) => void
}

/** How much to pay a Lightning request that names no amount, before its review. */
export function RequestAmountStep({
  request,
  native,
  canSend,
  amount,
  openChannelHref,
  onBack,
  onSubmit,
}: Props) {
  const { t } = useTranslation()
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()

  useStepBack({ onBack })

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string() }).transform((values, ctx) => {
        // A Lightning payment takes msat.
        const read = readAmount(values.amount, native, { allowsMsat: true })

        if (read.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: read.issue })

          return z.NEVER
        }

        return read.msat
      }),
    [readAmount, native],
  )
  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { amount: amount === null ? '' : toInputText(amount, native) },
  })
  const typed = readAmount(useWatch({ control, name: 'amount' }), native, {
    allowsMsat: true,
  }).msat
  const isAboveSendable = canSend !== undefined && typed !== null && BigInt(typed) > BigInt(canSend)

  return (
    <Controller
      control={control}
      name='amount'
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <AmountEntry
          asset={native}
          allowsMsat
          header={
            <TargetCard
              icon={ZapIcon}
              title={request.description?.trim() || shortId(request.request, 8)}
              description={request.kind === 'bolt11' ? t('Lightning invoice') : t('Offer')}
              isDisabled={false}
              onChange={onBack}
            />
          }
          assetSlot={<AssetLabel asset={native} />}
          availableSlot={
            canSend !== undefined && (
              <AvailableAmount
                label={t('Can send')}
                amount={format(canSend, native, { bare: true })}
                isDisabled={false}
                {...(canSend !== '0' && {
                  onMax: () =>
                    setValue('amount', toInputText(canSend, native), { shouldValidate: true }),
                })}
              />
            )
          }
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          inputRef={ref}
          // An empty field has nothing wrong in it yet.
          error={value === '' ? undefined : error?.message}
          submitLabel={t('Continue')}
          pendingLabel={t('Checking…')}
          onSubmit={() => void handleSubmit(onSubmit)()}
          isPending={false}
          isSubmitDisabled={!isValid || isAboveSendable}
        >
          {isAboveSendable && (
            <SendLimitAlert canSend={canSend} asset={native} openChannelHref={openChannelHref} />
          )}
        </AmountEntry>
      )}
    />
  )
}
