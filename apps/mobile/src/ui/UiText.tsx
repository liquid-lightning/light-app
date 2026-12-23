import * as Slot from '@rn-primitives/slot'
import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { Platform, type Role, Text as RNText } from 'react-native'

import { cn } from '@/theme/utils'

const textVariants = cva(
  cn(
    'text-foreground text-base',
    Platform.select({
      web: 'select-text',
    }),
  ),
  {
    variants: {
      variant: {
        default: '',

        // Typography Button variants
        'button-large': cn('font-serif text-[20px] leading-6 font-medium tracking-[0.32px]'),
        'button-medium': cn('font-serif text-[18px] leading-5.5 font-medium tracking-[0.28px]'),
        'button-small': cn('font-serif text-[14px] leading-4.5 font-medium tracking-[0.24px]'),

        // Typography Caption variants
        caption1: cn('font-serif text-[14px] leading-4.5 font-medium'),
        caption2: cn('font-serif text-[12px] leading-4 font-medium'),
        caption3: cn('font-serif text-[10px] leading-3 font-medium'),

        // Typography Overline variants
        overline1: cn('font-serif text-[14px] leading-4.5 font-bold tracking-[0.56px]'),
        overline2: cn('font-serif text-[12px] leading-4 font-bold tracking-[0.48px]'),
        overline3: cn('font-serif text-[10px] leading-3 font-bold tracking-[0.4px]'),

        // A large amount, on its own as a page's or a card's figure
        ['amount-display']: cn('font-display text-[48px] leading-[54px] tracking-[-1.5px]'),

        ['display-large']: cn(
          'font-sans text-[57px] leading-16 font-normal tracking-[-0.25px] not-italic',
        ),
        ['display-medium']: cn(
          'font-sans text-[45px] leading-13 font-normal tracking-[0px] not-italic',
        ),
        ['display-small']: cn(
          'font-sans text-[36px] leading-11 font-normal tracking-[0px] not-italic',
        ),

        ['headline-large']: cn(
          'font-sans text-[32px] leading-10 font-normal tracking-[0px] not-italic',
        ),
        ['headline-medium']: cn(
          'font-sans text-[28px] leading-9 font-normal tracking-[0px] not-italic',
        ),
        ['headline-small']: cn(
          'font-sans text-[24px] leading-8 font-normal tracking-[0px] not-italic',
        ),

        ['title-large']: cn(
          'font-sans text-[22px] leading-7 font-medium tracking-[0px] not-italic',
        ),
        ['title-medium']: cn(
          'font-sans text-[16px] leading-6 font-medium tracking-[0.15px] not-italic',
        ),
        ['title-small']: cn(
          'font-sans text-[14px] leading-5 font-medium tracking-[0.1px] not-italic',
        ),

        ['label-large']: cn(
          'font-serif text-[14px] leading-5 font-medium tracking-[0.1px] not-italic',
        ),
        ['label-medium']: cn(
          'font-serif text-[12px] leading-4 font-medium tracking-[0.5px] not-italic',
        ),
        ['label-small']: cn(
          'font-serif text-[11px] leading-4 font-medium tracking-[0.5px] not-italic',
        ),

        ['body-large']: cn(
          'font-serif text-[16px] leading-6 font-normal tracking-[0.5px] not-italic',
        ),
        ['body-medium']: cn(
          'font-serif text-[14px] leading-5 font-normal tracking-[0.25px] not-italic',
        ),
        ['body-small']: cn(
          'font-serif text-[12px] leading-4 font-normal tracking-[0.4px] not-italic',
        ),
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

type TextVariantProps = VariantProps<typeof textVariants>

type TextVariant = NonNullable<TextVariantProps['variant']>

const ROLE: Partial<Record<TextVariant, Role>> = {
  ['display-large']: 'heading',
  ['display-medium']: 'heading',
  ['display-small']: 'heading',
  ['headline-large']: 'heading',
  ['headline-medium']: 'heading',
  ['headline-small']: 'heading',
  ['title-large']: 'heading',
  ['title-medium']: 'heading',
  ['title-small']: 'heading',
}

const ARIA_LEVEL: Partial<Record<TextVariant, string>> = {
  ['display-large']: '1',
  ['display-medium']: '2',
  ['display-small']: '3',
  ['title-large']: '4',
  ['title-medium']: '5',
  ['title-small']: '6',
}

const TextClassContext = React.createContext<string | undefined>(undefined)

function Text({
  className,
  asChild = false,
  variant = 'default',
  ...props
}: React.ComponentProps<typeof RNText> &
  TextVariantProps &
  React.RefAttributes<RNText> & {
    asChild?: boolean
  }) {
  const textClass = React.useContext(TextClassContext)
  const Component = asChild ? Slot.Text : RNText
  return (
    <Component
      className={cn(textVariants({ variant }), textClass, className)}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      {...props}
    />
  )
}

export { Text as UiText, TextClassContext as UiTextClassContext }
