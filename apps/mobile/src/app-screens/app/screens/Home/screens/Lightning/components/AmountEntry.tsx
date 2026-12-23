import { FieldError, TextField } from 'heroui-native'
import type { ReactNode } from 'react'
import type { RefCallBack } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { TextInput, View } from 'react-native'
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller'
import { useCSSVariable } from 'uniwind'

import { toAmountText } from '@/app-screens/app/screens/Home/screens/Lightning/amount-text'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { cn, useAppPaddings } from '@/theme/utils'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

// The numerals step down once they would reach the unit after them.
const LONG_AMOUNT = 9
// Under the button, to the keyboard or the tab bar.
const BUTTON_GAP = 12

type Props = {
  asset: LightningDisplayAsset
  /** Names the asset, or picks another one. */
  assetSlot: ReactNode
  /** What there is to move, on the asset's line, with Max when it can be taken whole. */
  availableSlot: ReactNode
  value: string
  onChange: (text: string) => void
  onBlur: () => void
  inputRef: RefCallBack
  /** Why the amount can't move. */
  error: string | undefined
  /** What the move takes and costs, following the amount. */
  children: ReactNode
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
  assetSlot,
  availableSlot,
  value,
  onChange,
  onBlur,
  inputRef,
  error,
  children,
  submitLabel,
  pendingLabel,
  onSubmit,
  isPending,
  isSubmitDisabled,
}: Props) {
  const { t } = useTranslation()
  const { unit, unitLabel } = useMsatFormat()
  const placeholderColor = String(useCSSVariable('--muted'))
  const accent = String(useCSSVariable('--accent'))
  const appPaddings = useAppPaddings()
  const isKeyboardVisible = useKeyboardState(state => state.isVisible)
  // On-chain moves take whole base units: no msat, and no decimals at all in sats.
  const decimals = asset.isNative && unit === 'sat' ? 0 : asset.precision

  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
      <UiPage className='gap-4'>
        <TextField isDisabled={isPending} isInvalid={error !== undefined} className='gap-1'>
          <View className='min-h-8 flex-row items-center justify-between gap-3'>
            {assetSlot}
            <View className='shrink'>{availableSlot}</View>
          </View>
          <View className='flex-row items-baseline gap-1.5'>
            <TextInput
              ref={inputRef}
              value={value}
              onChangeText={text => onChange(toAmountText(text, decimals))}
              onBlur={onBlur}
              editable={!isPending}
              autoFocus
              keyboardType={decimals === 0 ? 'number-pad' : 'decimal-pad'}
              placeholder='0'
              placeholderTextColor={placeholderColor}
              selectionColor={accent}
              accessibilityLabel={t('Amount ({{unit}})', { unit: unitLabel(asset) })}
              className={cn(
                'font-display text-foreground shrink p-0 tracking-[-1.5px]',
                value.length <= LONG_AMOUNT && 'text-[48px]',
                value.length > LONG_AMOUNT && 'text-[36px]',
              )}
            />
            <UiText variant='title-medium' className='text-muted font-normal'>
              {unitLabel(asset)}
            </UiText>
          </View>
          <FieldError>{error}</FieldError>
        </TextField>
        {children}
      </UiPage>
      {/* It holds still over the keyboard while the lines above it follow the amount. */}
      <View
        className='bg-background pt-2'
        style={{
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
          // The bottom inset holds the tab bar, which the keyboard covers.
          paddingBottom: (isKeyboardVisible ? 0 : appPaddings.bottom) + BUTTON_GAP,
        }}
      >
        <UiButtonPending
          size='lg'
          isPending={isPending}
          pendingLabel={pendingLabel}
          isDisabled={isSubmitDisabled}
          onPress={onSubmit}
        >
          {submitLabel}
        </UiButtonPending>
      </View>
    </KeyboardAvoidingView>
  )
}
