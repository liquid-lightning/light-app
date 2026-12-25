import { FieldError, TextField } from 'heroui-native'
import type { ReactNode } from 'react'
import type { RefCallBack } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiAmountInput } from '@/ui/UiAmountInput'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { toAmountText } from './amount-text'

type Props = {
  asset: LightningDisplayAsset
  /** A Lightning amount finer than a whole base unit can be typed. */
  allowsMsat?: boolean
  /** What the amount is about, above it: whom it goes to. */
  header?: ReactNode
  /** Names the asset, or picks another one. */
  assetSlot: ReactNode
  /** What there is to move, on the asset's line, with Max when it can be taken whole. */
  availableSlot?: ReactNode
  value: string
  onChange: (text: string) => void
  onBlur: () => void
  inputRef: RefCallBack
  /** Why the amount can't move. */
  error: string | undefined
  /** The keyboard comes up with the page; not where the amount is already set. */
  autoFocus?: boolean
  /** What the move ran into, over its button. */
  notice?: ReactNode
  /** What the move takes and costs, following the amount. */
  children: ReactNode
  /** `children` have fields of their own. */
  hasFields?: boolean
  submitLabel: string
  pendingLabel: string
  onSubmit: () => void
  isPending: boolean
  isSubmitDisabled: boolean
}

/**
 * A move of money as one screen: the big amount is the field itself, typed on the system
 * keyboard, what the move does reads under it, and one button makes it.
 */
export function AmountEntry({
  asset,
  allowsMsat = false,
  header,
  assetSlot,
  availableSlot,
  value,
  onChange,
  onBlur,
  inputRef,
  error,
  autoFocus = true,
  notice,
  children,
  hasFields,
  submitLabel,
  pendingLabel,
  onSubmit,
  isPending,
  isSubmitDisabled,
}: Props) {
  const { t } = useTranslation()
  const { unit, unitLabel, inputDecimals } = useMsatFormat()
  const decimals = (() => {
    if (allowsMsat) return inputDecimals(asset)

    // Moves take whole base units: no msat, and no decimals at all in sats.
    return asset.isNative && unit === 'sat' ? 0 : asset.precision
  })()

  return (
    <ActionPage
      className='gap-4'
      hasFields={hasFields}
      notice={notice}
      // It holds still over the keyboard while the lines above it follow the amount.
      actions={
        <UiButtonPending
          size='lg'
          isPending={isPending}
          pendingLabel={pendingLabel}
          isDisabled={isSubmitDisabled}
          onPress={onSubmit}
        >
          {submitLabel}
        </UiButtonPending>
      }
    >
      {header}
      <TextField isDisabled={isPending} isInvalid={error !== undefined} className='gap-1'>
        <View className='min-h-8 flex-row items-center justify-between gap-3'>
          {assetSlot}
          <View className='shrink'>{availableSlot}</View>
        </View>
        <View className='flex-row items-baseline gap-1.5'>
          <UiAmountInput
            ref={inputRef}
            value={value}
            onChangeText={text => onChange(toAmountText(text, decimals))}
            onBlur={onBlur}
            hasDecimals={decimals > 0}
            isDisabled={isPending}
            autoFocus={autoFocus}
            accessibilityLabel={t('Amount ({{unit}})', { unit: unitLabel(asset) })}
            className='shrink'
          />
          <UiText variant='title-medium' className='text-muted font-normal'>
            {unitLabel(asset)}
          </UiText>
        </View>
        <FieldError>{error}</FieldError>
      </TextField>
      {children}
    </ActionPage>
  )
}
