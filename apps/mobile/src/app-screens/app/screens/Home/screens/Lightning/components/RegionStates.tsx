import { Button, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { Fragment, type PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

type LoadingProps = PropsWithChildren<{
  /** What is being read, for screen readers. */
  label: string
}>

/**
 * A region still reading its first data: placeholders shaped like the page it
 * becomes, under one shared shimmer. The children are `SkeletonGroup.Item`s and
 * the skeleton parts below, laid out as the page lays out its content.
 */
export function RegionLoading({ label, children }: LoadingProps) {
  return (
    <View accessible accessibilityRole='progressbar' accessibilityLabel={label}>
      <SkeletonGroup isLoading className='gap-6'>
        {children}
      </SkeletonGroup>
    </View>
  )
}

type RowProps = {
  /** A leading avatar (`ListGroup.ItemPrefix`). */
  hasPrefix?: boolean
  /** A second line under the title (`ListGroup.ItemDescription`). */
  hasDescription?: boolean
  /** Lines stacked in the row's `ListGroup.ItemSuffix`; none, one value, or a value and its notes. */
  suffixLines?: number
}

type ListProps = RowProps & {
  rows: number
  /** `Separator`s between the rows, as the page's list draws them. */
  hasSeparators?: boolean
}

/** A `ListGroup` still reading, row for row as `ListGroup.Item` lays them out. Inside `RegionLoading`. */
export function SkeletonList({ rows, hasSeparators = false, ...row }: ListProps) {
  return (
    <ListGroup>
      {Array.from({ length: rows }, (_, index) => (
        <Fragment key={index}>
          {hasSeparators && index > 0 && <Separator />}
          <SkeletonRow {...row} />
        </Fragment>
      ))}
    </ListGroup>
  )
}

function SkeletonRow({ hasPrefix = false, hasDescription = false, suffixLines = 1 }: RowProps) {
  return (
    <View className='flex-row items-center gap-3 p-4'>
      {hasPrefix && <SkeletonGroup.Item className='size-8 rounded-full' />}
      <View className='flex-1'>
        <SkeletonLine className='w-1/2' />
        {hasDescription && <SkeletonLine className='w-1/3' isSmall />}
      </View>
      {suffixLines > 0 && (
        <View className='items-end gap-1'>
          {Array.from({ length: suffixLines }, (_, index) => (
            <SkeletonLine
              key={index}
              className={index === 0 ? 'w-20' : 'w-14'}
              isSmall={index > 0}
            />
          ))}
        </View>
      )}
    </View>
  )
}

type LineProps = {
  className?: string
  /** A small text line (a description or caption) rather than a body one. */
  isSmall?: boolean
}

/** One line of text still reading, as tall as the line it stands in for. Inside `RegionLoading`. */
export function SkeletonLine({ className, isSmall = false }: LineProps) {
  return (
    <View className={cn('justify-center', isSmall ? 'h-5' : 'h-6', className)}>
      <SkeletonGroup.Item className={cn('rounded-md', isSmall ? 'h-3' : 'h-4')} />
    </View>
  )
}

/** A paragraph still reading: full lines and a shorter last one. Inside `RegionLoading`. */
export function SkeletonParagraph({ lines }: { lines: number }) {
  return (
    <View>
      {Array.from({ length: lines }, (_, index) => (
        <SkeletonLine key={index} className={index === lines - 1 ? 'w-2/3' : 'w-full'} />
      ))}
    </View>
  )
}

/** A form field still reading: its label over its input. Inside `RegionLoading`. */
export function SkeletonField() {
  return (
    <View className='gap-2'>
      <SkeletonLine className='w-24' isSmall />
      <SkeletonGroup.Item className='h-12 rounded-2xl' />
    </View>
  )
}

/** A full-width button still reading. Inside `RegionLoading`. */
export function SkeletonButton({ className }: { className?: string }) {
  return <SkeletonGroup.Item className={cn('h-12 rounded-full', className)} />
}

type FailedProps = {
  title: string
  /** Why, in the user's terms. */
  description: string
  /** Reads it again; none when reading again cannot help (a record the node does not know). */
  onRetry?: () => void
  /** The retry's label: "Try again" unless the failure names its own ("Reconnect"). */
  retryLabel?: string
  isRetrying?: boolean
}

/** A region whose first read failed, with a retry. */
export function RegionFailed({
  title,
  description,
  onRetry,
  retryLabel,
  isRetrying = false,
}: FailedProps) {
  const { t } = useTranslation()

  return (
    <UiEmpty>
      <UiEmptyHeader>
        <UiEmptyTitle>{title}</UiEmptyTitle>
        <UiEmptyDescription>{description}</UiEmptyDescription>
      </UiEmptyHeader>
      {onRetry && (
        <Button isDisabled={isRetrying} onPress={onRetry}>
          {retryLabel ?? t('Try again')}
        </Button>
      )}
    </UiEmpty>
  )
}

/** A region with nothing to list: a line, or a title with what to do about it. */
export function RegionEmpty({ title, description }: { title: string; description?: string }) {
  return (
    <UiEmpty>
      <UiEmptyHeader>
        {description === undefined && <UiEmptyDescription>{title}</UiEmptyDescription>}
        {description !== undefined && (
          <>
            <UiEmptyTitle>{title}</UiEmptyTitle>
            <UiEmptyDescription>{description}</UiEmptyDescription>
          </>
        )}
      </UiEmptyHeader>
    </UiEmpty>
  )
}
