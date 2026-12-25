import { cva, type VariantProps } from 'class-variance-authority'
import { ComponentProps } from 'react'
import { type ViewProps, View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiText, UiTextClassContext } from '@/ui/UiText'

function Empty({ className, ...props }: ViewProps) {
  return (
    <UiTextClassContext value={cn('text-center text-balance')}>
      <View
        className={cn(
          'min-w-0 flex-col items-center justify-center gap-6 rounded-lg p-6',
          className,
        )}
        {...props}
      />
    </UiTextClassContext>
  )
}

function EmptyHeader({ className, ...props }: ViewProps) {
  return (
    <UiTextClassContext value={cn('text-center text-balance')}>
      <View className={cn('flex max-w-sm flex-col items-center gap-2', className)} {...props} />
    </UiTextClassContext>
  )
}

const emptyMediaVariants = cva('mb-2 shrink-0 flex-row items-center justify-center', {
  variants: {
    variant: {
      default: 'bg-transparent',
      icon: 'bg-surface text-foreground size-10 shrink-0 flex-row items-center justify-center rounded-lg',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
})

function EmptyMedia({
  className,
  variant = 'default',
  ...props
}: ViewProps & VariantProps<typeof emptyMediaVariants>) {
  return <View className={cn(emptyMediaVariants({ variant, className }))} {...props} />
}

function EmptyTitle({ className, ...props }: ComponentProps<typeof UiText>) {
  return (
    <UiTextClassContext value={cn('text-center text-lg font-medium')}>
      <UiText className={cn('tracking-tight', className)} {...props} />
    </UiTextClassContext>
  )
}

function EmptyDescription({ className, ...props }: ComponentProps<typeof UiText>) {
  return (
    <UiTextClassContext value={cn('text-muted text-center text-sm/relaxed')}>
      <UiText className={cn(className)} {...props} />
    </UiTextClassContext>
  )
}

function EmptyContent({ className, ...props }: ViewProps) {
  return (
    <UiTextClassContext value={cn('text-sm text-balance')}>
      <View
        className={cn('flex w-full max-w-sm min-w-0 flex-col items-center gap-4', className)}
        {...props}
      />
    </UiTextClassContext>
  )
}

export {
  Empty as UiEmpty,
  EmptyContent as UiEmptyContent,
  EmptyDescription as UiEmptyDescription,
  EmptyHeader as UiEmptyHeader,
  EmptyMedia as UiEmptyMedia,
  EmptyTitle as UiEmptyTitle,
}
