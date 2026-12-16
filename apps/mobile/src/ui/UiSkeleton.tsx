import { ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { Fragment, type PropsWithChildren } from 'react'
import { View } from 'react-native'

import { cn } from '@/theme/utils'

type LoadingProps = PropsWithChildren<{
  /** What is being read, for screen readers. */
  label: string
  /** Lays out the placeholders; `gap-6` unless set. */
  className?: string
}>

/**
 * A region still reading its first data: placeholders shaped like the content
 * it becomes, under one shared shimmer. The children are `SkeletonGroup.Item`s
 * and the `UiSkeleton.*` parts, laid out as the region lays out its content.
 */
function SkeletonRoot({ label, className, children }: LoadingProps) {
  return (
    <View accessible accessibilityRole='progressbar' accessibilityLabel={label}>
      <SkeletonGroup isLoading className={cn('gap-6', className)}>
        {children}
      </SkeletonGroup>
    </View>
  )
}

type RowProps = {
  /** A leading icon (20 px) or avatar (`UiAvatarInitial size='sm'`), as `ListGroup.ItemPrefix` holds it. */
  prefix?: 'icon' | 'avatar'
  /** A second line under the title (`ListGroup.ItemDescription`). */
  hasDescription?: boolean
  /** Lines stacked in the row's `ListGroup.ItemSuffix`; none, one value, or a value and its notes. */
  suffixLines?: number
}

type RowsProps = RowProps & {
  rows: number
  /** `Separator`s between the rows, as the list they stand in for draws them. */
  hasSeparators?: boolean
}

/** Rows still reading, as `ListGroup.Item` lays them out. Inside `UiSkeleton` and a list. */
function SkeletonRows({ rows, hasSeparators = false, ...row }: RowsProps) {
  return Array.from({ length: rows }, (_, index) => (
    <Fragment key={index}>
      {hasSeparators && index > 0 && <Separator />}
      <SkeletonRow {...row} />
    </Fragment>
  ))
}

/** A `ListGroup` still reading, row for row. Inside `UiSkeleton`. */
function SkeletonList(props: RowsProps) {
  return (
    <ListGroup>
      <SkeletonRows {...props} />
    </ListGroup>
  )
}

function SkeletonRow({ prefix, hasDescription = false, suffixLines = 1 }: RowProps) {
  return (
    <View className='flex-row items-center gap-3 p-4'>
      {prefix === 'icon' && <SkeletonGroup.Item className='size-5 rounded-md' />}
      {prefix === 'avatar' && <SkeletonGroup.Item className='size-10 rounded-full' />}
      <View className='flex-1'>
        <SkeletonLine className='w-1/2' />
        {hasDescription && <SkeletonLine className='w-1/3' isSmall />}
      </View>
      {suffixLines > 0 && (
        <View className='items-end gap-1'>
          {Array.from({ length: suffixLines }, (_, index) => (
            <SkeletonLine
              key={index}
              className={cn(index === 0 && 'w-20', index > 0 && 'w-14')}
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

/** One line of text still reading, as tall as the line it stands in for. Inside `UiSkeleton`. */
function SkeletonLine({ className, isSmall = false }: LineProps) {
  return (
    <View className={cn('justify-center', isSmall && 'h-5', !isSmall && 'h-6', className)}>
      <SkeletonGroup.Item className={cn('rounded-md', isSmall && 'h-3', !isSmall && 'h-4')} />
    </View>
  )
}

/** A paragraph still reading: full lines and a shorter last one. Inside `UiSkeleton`. */
function SkeletonParagraph({ lines }: { lines: number }) {
  return (
    <View>
      {Array.from({ length: lines }, (_, index) => (
        <SkeletonLine key={index} className={cn(index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </View>
  )
}

/** A form field still reading: its label over its input, spaced as `TextField`. Inside `UiSkeleton`. */
function SkeletonField() {
  return (
    <View className='gap-1.5'>
      <SkeletonLine className='w-24' />
      <SkeletonGroup.Item className='h-12 rounded-2xl' />
    </View>
  )
}

type ButtonProps = {
  /** The `Button` size it stands in for; `md` unless set. */
  size?: 'md' | 'lg'
  className?: string
}

/** A full-width button still reading, as tall as the button. Inside `UiSkeleton`. */
function SkeletonButton({ size = 'md', className }: ButtonProps) {
  return (
    <SkeletonGroup.Item
      className={cn('rounded-full', size === 'md' && 'h-12', size === 'lg' && 'h-14', className)}
    />
  )
}

export const UiSkeleton = Object.assign(SkeletonRoot, {
  Rows: SkeletonRows,
  List: SkeletonList,
  Line: SkeletonLine,
  Paragraph: SkeletonParagraph,
  Field: SkeletonField,
  Button: SkeletonButton,
})
