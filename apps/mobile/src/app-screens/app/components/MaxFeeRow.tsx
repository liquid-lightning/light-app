import { zodResolver } from '@hookform/resolvers/zod'
import type { Msat } from '@repo/wallet-core'
import { type BottomSheetRef, Button } from 'heroui-native'
import { useMemo, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { EditableFact } from '@/app-screens/app/components/EditableFact'
import { MsatAmountField } from '@/app-screens/app/components/MsatAmountField'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiText } from '@/ui/UiText'

// The node's own default (xpay's `maxfee`): 1% of the amount, and at least 5 sats.
const AUTOMATIC_SHARE = 100n
const AUTOMATIC_MIN = 5_000n

/** The most a payment of `amount` may cost in routing fees unless the payer says otherwise. */
export function automaticMaxFee(amount: Msat): Msat {
  const share = BigInt(amount) / AUTOMATIC_SHARE

  return (share > AUTOMATIC_MIN ? share : AUTOMATIC_MIN).toString()
}

type Props = {
  /** What is paid, which sets the automatic limit. */
  amount: Msat
  /** The payer's own limit; null: automatic. */
  value: Msat | null
  asset: LightningDisplayAsset
  isDisabled: boolean
  onChange: (maxFee: Msat | null) => void
}

/** The most the payment may cost in fees; a press sets another limit. */
export function MaxFeeRow({ amount, value, asset, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const sheetRef = useRef<BottomSheetRef>(null)

  return (
    <EditableFact
      ref={sheetRef}
      label={t('Maximum fee')}
      value={format(value ?? automaticMaxFee(amount), asset, { full: true, hideable: false })}
      isDisabled={isDisabled}
    >
      <MaxFeeForm
        amount={amount}
        value={value}
        asset={asset}
        onSave={maxFee => {
          onChange(maxFee)
          sheetRef.current?.dismiss().catch(() => {})
        }}
      />
    </EditableFact>
  )
}

type FormProps = Pick<Props, 'amount' | 'value' | 'asset'> & {
  onSave: (maxFee: Msat | null) => void
}

function MaxFeeForm({ amount, value, asset, onSave }: FormProps) {
  const { t } = useTranslation()
  const { format, parse, toInputText } = useMsatFormat()

  const formSchema = useMemo(
    () =>
      z.object({
        maxFee: z.string().refine(input => input === '' || parse(input, asset) !== null, {
          message: t('Enter a valid amount.'),
        }),
      }),
    [t, parse, asset],
  )

  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { maxFee: value === null ? '' : toInputText(value, asset) },
  })

  const save = handleSubmit(({ maxFee }) => onSave(maxFee === '' ? null : parse(maxFee, asset)))

  return (
    <>
      <Controller
        control={control}
        name='maxFee'
        render={({ field: { value: input, onChange, onBlur, ref }, fieldState: { error } }) => (
          <MsatAmountField
            ref={ref}
            value={input}
            onChange={onChange}
            onBlur={onBlur}
            error={error?.message}
            asset={asset}
            placeholder={toInputText(automaticMaxFee(amount), asset)}
            isDisabled={false}
          />
        )}
      />
      <UiText variant='body-small' className='text-muted'>
        {t('Leave it empty for the automatic limit: 1% of the amount, at least {{amount}}.', {
          amount: format(AUTOMATIC_MIN.toString(), asset, { hideable: false }),
        })}
      </UiText>
      <Button size='lg' isDisabled={!isValid} onPress={() => void save()}>
        {t('Save')}
      </Button>
    </>
  )
}
