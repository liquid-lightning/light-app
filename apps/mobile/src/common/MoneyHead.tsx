import { cva, type VariantProps } from 'class-variance-authority'
import { SkeletonGroup, Spinner } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

const markIconVariants = cva('', {
  variants: {
    tone: {
      default: 'text-foreground',
      muted: 'text-muted',
      accent: 'text-accent',
      success: 'text-success',
      danger: 'text-danger',
    },
  },
  defaultVariants: { tone: 'default' },
})

type MarkProps = VariantProps<typeof markIconVariants> & {
  icon: LucideIcon
  isFilled?: boolean
  /** A spinner in the icon's place: it is still on its way. */
  isPending?: boolean
}

/** The pressed circle over an amount: what kind of move it is, or how it ended. */
export function MoneyMark({ icon, tone, isFilled = false, isPending = false }: MarkProps) {
  return (
    <UiDeboss depth='deep' className='size-16 items-center justify-center'>
      {(() => {
        if (isPending) return <Spinner size='md' />

        return (
          <UiLucideIcon
            as={icon}
            size={26}
            className={markIconVariants({ tone })}
            fill={isFilled ? 'currentColor' : 'none'}
          />
        )
      })()}
    </UiDeboss>
  )
}

type Props = {
  mark: ReactNode
  /** What happens or happened: "You send". */
  label: string
  /** Its number and, muted beside it, its unit; none when the amount is not known. */
  amount?: { value: string; unit: string }
  /** Under the amount: a status chip, a date. */
  children?: ReactNode
  /** What it means or what comes next, last. */
  description?: string
}

/** The head of a page about one amount: its mark, what it is, and the amount. */
export function MoneyHead({ mark, label, amount, children, description }: Props) {
  return (
    <View className='items-center'>
      {mark}
      <UiText
        variant='body-large'
        className='text-muted mt-3.5 text-center'
        numberOfLines={2}
        role='heading'
      >
        {label}
      </UiText>
      {amount && (
        <View
          className='mt-1.5 flex-row items-baseline justify-center gap-1.5'
          accessible
          accessibilityLabel={`${amount.value} ${amount.unit}`}
        >
          <UiText
            variant='amount-display'
            className='shrink'
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {amount.value}
          </UiText>
          <UiText variant='title-medium' className='text-muted font-normal'>
            {amount.unit}
          </UiText>
        </View>
      )}
      {children !== undefined && (
        <View className='mt-3 flex-row items-center justify-center gap-2'>{children}</View>
      )}
      {description !== undefined && (
        <UiText variant='body-medium' className='text-muted mt-3 px-6 text-center'>
          {description}
        </UiText>
      )}
    </View>
  )
}

type SkeletonProps = {
  /** The page's head has a chip or a date under the amount. */
  hasStatus?: boolean
  /** The page's head ends with a description. */
  hasDescription?: boolean
}

/** A `MoneyHead` still reading, line for line. Inside `UiSkeleton`. */
export function MoneyHeadSkeleton({ hasStatus = false, hasDescription = false }: SkeletonProps) {
  return (
    <View className='items-center'>
      <SkeletonGroup.Item className='size-16 rounded-full' />
      <UiSkeleton.Line className='mt-3.5 w-24' />
      <SkeletonGroup.Item className='mt-1.5 h-[54px] w-48 rounded-xl' />
      {hasStatus && <SkeletonGroup.Item className='mt-3 h-6 w-28 rounded-full' />}
      {hasDescription && <UiSkeleton.Line className='mt-3 w-2/3' isSmall />}
    </View>
  )
}
