import { cva, type VariantProps } from 'class-variance-authority'
import { SkeletonGroup, Spinner } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'

import { SHARED_MOVE } from '@/theme/shared-transition'
import { cn } from '@/theme/utils'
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

export const MARK_SIZE = 64
export const MARK_FACE_SIZE = 26

/** The tags of the parts of a mark tagged `tag`, each moving on its own. */
export const markTagsOf = (tag: string | undefined) => ({
  circle: tag && `${tag}-circle`,
  rowIcon: tag && `${tag}-row-icon`,
  face: tag && `${tag}-face`,
})

export type MarkFaceProps = VariantProps<typeof markIconVariants> & {
  icon: LucideIcon
  isFilled?: boolean
  /** A spinner in the icon's place: it is still on its way. */
  isPending?: boolean
}

/** What lies in a mark's circle. */
export function MarkFace({ icon, tone, isFilled = false, isPending = false }: MarkFaceProps) {
  return (
    <View
      className='items-center justify-center'
      style={{ width: MARK_FACE_SIZE, height: MARK_FACE_SIZE }}
    >
      {(() => {
        if (isPending) return <Spinner size='md' />

        return (
          <UiLucideIcon
            as={icon}
            size={MARK_FACE_SIZE}
            className={markIconVariants({ tone })}
            fill={isFilled ? 'currentColor' : 'none'}
          />
        )
      })()}
    </View>
  )
}

type MarkProps = MarkFaceProps & {
  /** Pairs it with the icon of the row that opens the page, which grows into it. */
  transition?: {
    tag: string
    /** The row's icon, when the mark shows another. */
    rowIcon?: LucideIcon
  }
}

/** The pressed circle over an amount: what kind of move it is, or how it ended. */
export function MoneyMark({ transition, ...face }: MarkProps) {
  const tags = markTagsOf(transition?.tag)

  return (
    <View className='items-center justify-center' style={{ width: MARK_SIZE, height: MARK_SIZE }}>
      {/* The press is held, not animated: Reanimated would turn its inner shadows outward. */}
      <Animated.View
        sharedTransitionTag={tags.circle}
        sharedTransitionStyle={SHARED_MOVE}
        className='absolute inset-0'
      >
        <UiDeboss depth='deep' className='flex-1' />
      </Animated.View>
      <Animated.View
        sharedTransitionTag={transition?.rowIcon ? tags.face : tags.rowIcon}
        sharedTransitionStyle={SHARED_MOVE}
      >
        <MarkFace {...face} />
      </Animated.View>
      {/* The row's icon fades away on this one, and back out of it. */}
      {transition?.rowIcon && (
        <Animated.View
          sharedTransitionTag={tags.rowIcon}
          sharedTransitionStyle={SHARED_MOVE}
          className='absolute'
          style={{
            left: (MARK_SIZE - MARK_FACE_SIZE) / 2,
            top: (MARK_SIZE - MARK_FACE_SIZE) / 2,
            opacity: 0,
          }}
        >
          <MarkFace icon={transition.rowIcon} />
        </Animated.View>
      )}
    </View>
  )
}

type Props = {
  /** None for an amount nothing happens to yet. */
  mark?: ReactNode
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
        className={cn('text-muted text-center', mark !== undefined && 'mt-3.5')}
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
  /** The page's head has a mark over its label. */
  hasMark?: boolean
  /** The page's head has a chip or a date under the amount. */
  hasStatus?: boolean
  /** The page's head ends with a description. */
  hasDescription?: boolean
}

/** A `MoneyHead` still reading, line for line. Inside `UiSkeleton`. */
export function MoneyHeadSkeleton({
  hasMark = true,
  hasStatus = false,
  hasDescription = false,
}: SkeletonProps) {
  return (
    <View className='items-center'>
      {hasMark && <SkeletonGroup.Item className='mb-3.5 size-16 rounded-full' />}
      <UiSkeleton.Line className='w-24' />
      <SkeletonGroup.Item className='mt-1.5 h-[54px] w-48 rounded-xl' />
      {hasStatus && <SkeletonGroup.Item className='mt-3 h-6 w-28 rounded-full' />}
      {hasDescription && <UiSkeleton.Line className='mt-3 w-2/3' isSmall />}
    </View>
  )
}
