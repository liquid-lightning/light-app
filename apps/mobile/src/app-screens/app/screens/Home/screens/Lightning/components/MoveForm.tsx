import { zodResolver } from '@hookform/resolvers/zod'
import type { Msat, NodeMoveInput } from '@repo/wallet-core'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { PressableFeedback } from 'heroui-native'
import { type ReactNode, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiText } from '@/ui/UiText'

import { AmountEntry } from './AmountEntry'
import { AssetLabel } from './AssetSelect'

// Long enough that typing an amount reads one review, not one per digit.
const REVIEW_DEBOUNCE_MS = 300

/** An amount, or everything that can move. */
export type MoveAmount = NodeMoveInput['amount']

type Props = {
  asset: LightningDisplayAsset
  /** What the amount comes out of: "In wallet". */
  availableLabel: string
  /** The most that can move; undefined until read. */
  available: Msat | undefined
  /** Max takes everything, its fee included, instead of the amount shown. */
  takesAll?: boolean
  defaultAmount?: Msat
  /** What the move does and costs, for the amount typed (null while there is none to go by). */
  renderReview: (amount: MoveAmount | null) => ReactNode
  submitLabel: string
  onSubmit: (amount: MoveAmount) => void
  isPending: boolean
  /** Why the move failed to start. */
  failure: string | null
}

/** A move of one asset between two places, with Max: how much, what it costs, and the move. */
export function MoveForm({
  asset,
  availableLabel,
  available,
  takesAll = false,
  defaultAmount,
  renderReview,
  submitLabel,
  onSubmit,
  isPending,
  failure,
}: Props) {
  const { t } = useTranslation()
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  // Max as pressed; any edit makes the amount the user's again.
  const [isAll, setIsAll] = useState(false)

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string() }).transform((values, ctx) => {
        const amount = readAmount(values.amount, asset, { available })

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })

          return z.NEVER
        }

        return amount.msat
      }),
    [readAmount, asset, available],
  )

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { amount: defaultAmount ? toInputText(defaultAmount, asset) : '' },
  })
  const typed = useWatch({ control, name: 'amount' })
  const amount = ((): MoveAmount | null => {
    if (isAll && takesAll) return { all: true }

    return readAmount(typed, asset, { available }).msat
  })()
  const [reviewed] = useDebouncedValue(amount, { wait: REVIEW_DEBOUNCE_MS })
  const canTakeMax = available !== undefined && available !== '0'

  return (
    <Controller
      control={control}
      name='amount'
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <AmountEntry
          asset={asset}
          assetSlot={<AssetLabel asset={asset} />}
          availableSlot={
            available !== undefined && (
              <View className='flex-row items-center gap-1'>
                <UiText variant='body-small' className='text-muted shrink' numberOfLines={1}>
                  {availableLabel}{' '}
                  <UiText variant='body-small' className='text-foreground font-medium'>
                    {format(available, asset, { bare: true })}
                  </UiText>
                  {canTakeMax && ' ·'}
                </UiText>
                {canTakeMax && (
                  <PressableFeedback
                    accessibilityRole='button'
                    hitSlop={12}
                    isDisabled={isPending}
                    onPress={() => {
                      setValue('amount', toInputText(available, asset), { shouldValidate: true })
                      setIsAll(true)
                    }}
                  >
                    <UiText variant='body-small' className='text-foreground font-medium'>
                      {t('Max')}
                    </UiText>
                  </PressableFeedback>
                )}
              </View>
            )
          }
          value={value}
          onChange={text => {
            onChange(text)
            setIsAll(false)
          }}
          onBlur={onBlur}
          inputRef={ref}
          // An empty field has nothing wrong in it yet.
          error={value === '' ? undefined : error?.message}
          submitLabel={submitLabel}
          pendingLabel={t('Sending…')}
          onSubmit={() =>
            void handleSubmit(msat => onSubmit(isAll && takesAll ? { all: true } : msat))()
          }
          isPending={isPending}
          isSubmitDisabled={!isValid || available === undefined}
        >
          {renderReview(reviewed)}
          {failure !== null && <MutationErrorAlert message={failure} />}
        </AmountEntry>
      )}
    />
  )
}
