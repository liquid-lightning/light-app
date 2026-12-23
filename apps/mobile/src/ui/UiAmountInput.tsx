import type { ComponentProps } from 'react'
import { TextInput } from 'react-native'
import { useCSSVariable } from 'uniwind'

import { cn } from '@/theme/utils'

// The numerals step down once they would reach the unit after them.
const LONG_AMOUNT = 9

type Props = Omit<
  ComponentProps<typeof TextInput>,
  'value' | 'editable' | 'keyboardType' | 'placeholderTextColor' | 'selectionColor'
> & {
  value: string
  /** Whether it takes decimals, which picks the keyboard. */
  hasDecimals: boolean
  isDisabled: boolean
}

/** An amount typed straight into its display numerals, with no field around it. */
export function UiAmountInput({ value, hasDecimals, isDisabled, className, ...rest }: Props) {
  const placeholderColor = String(useCSSVariable('--muted'))
  const accent = String(useCSSVariable('--accent'))

  return (
    <TextInput
      placeholder='0'
      {...rest}
      value={value}
      editable={!isDisabled}
      keyboardType={hasDecimals ? 'decimal-pad' : 'number-pad'}
      placeholderTextColor={placeholderColor}
      selectionColor={accent}
      className={cn(
        'font-display text-foreground p-0 tracking-[-1.5px]',
        value.length <= LONG_AMOUNT && 'text-[48px]',
        value.length > LONG_AMOUNT && 'text-[36px]',
        className,
      )}
    />
  )
}
