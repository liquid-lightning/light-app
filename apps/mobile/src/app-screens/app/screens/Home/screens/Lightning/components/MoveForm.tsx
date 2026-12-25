import { zodResolver } from '@hookform/resolvers/zod'
import type { Msat, NodeMoveInput } from '@repo/wallet-core'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { type ReactNode, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { AssetLabel } from '@/app-screens/app/components/AssetLabel'
import { AvailableAmount } from '@/app-screens/app/components/AvailableAmount'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

// Long enough that typing an amount reads one review, not one per digit.
const REVIEW_DEBOUNCE_MS = 300

/** An amount, or everything that can move. */
export type MoveAmount = NodeMoveInput['amount']

type Props = {
  asset: LightningDisplayAsset
  /** What the amount is about, above it: whom it goes to. */
  header?: ReactNode
  /** What the amount comes out of: "In wallet". */
  availableLabel: string
  /** The most that can move; undefined until read. */
  available: Msat | undefined
  /** Max takes everything, its fee included, instead of the amount shown. */
  takesAll?: boolean
  defaultAmount?: MoveAmount
  /** What the move does and costs, for the amount typed (null while there is none to go by). */
  renderReview: (amount: MoveAmount | null) => ReactNode
  submitLabel: string
  /** The move can't be made whatever the amount; `renderReview` says why. */
  isBlocked?: boolean
  onSubmit: (amount: MoveAmount) => void
  isPending: boolean
  /** Why the move failed to start. */
  failure: string | null
}

/** A move of one asset between two places, with Max: how much, what it costs, and the move. */
export function MoveForm({
  asset,
  header,
  availableLabel,
  available,
  takesAll = false,
  defaultAmount,
  renderReview,
  submitLabel,
  isBlocked = false,
  onSubmit,
  isPending,
  failure,
}: Props) {
  const { t } = useTranslation()
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  // Max as pressed; any edit makes the amount the user's again.
  const [isAll, setIsAll] = useState(typeof defaultAmount === 'object')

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
    defaultValues: {
      amount: (() => {
        const amount = typeof defaultAmount === 'object' ? available : defaultAmount

        return amount === undefined ? '' : toInputText(amount, asset)
      })(),
    },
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
          header={header}
          assetSlot={<AssetLabel asset={asset} />}
          availableSlot={
            available !== undefined && (
              <AvailableAmount
                label={availableLabel}
                amount={format(available, asset, { bare: true })}
                isDisabled={isPending}
                {...(canTakeMax && {
                  onMax: () => {
                    setValue('amount', toInputText(available, asset), { shouldValidate: true })
                    setIsAll(true)
                  },
                })}
              />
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
          isSubmitDisabled={!isValid || available === undefined || isBlocked}
        >
          {renderReview(reviewed)}
          {failure !== null && <MutationErrorAlert message={failure} />}
        </AmountEntry>
      )}
    />
  )
}
