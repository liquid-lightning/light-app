import { ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { Fragment, type ReactNode } from 'react'
import { ScrollView, View } from 'react-native'

import { useAppPaddings } from '@/theme/utils'

type PageProps = {
  accessibilityLabel: string
  /** Lays out the placeholders, such as their gap. */
  className?: string
  children: ReactNode
}

/** A grouped-list page's placeholder, inset like the page's own scroll view. */
export function GroupedListPageSkeleton({ accessibilityLabel, className, children }: PageProps) {
  const appPaddings = useAppPaddings()

  return (
    <ScrollView
      className='bg-background flex-1'
      contentInsetAdjustmentBehavior='automatic'
      contentContainerClassName='py-4'
      contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
      scrollEnabled={false}
    >
      <SkeletonGroup className={className} accessibilityLabel={accessibilityLabel}>
        {children}
      </SkeletonGroup>
    </ScrollView>
  )
}

type RowsProps = {
  rows: number
  leading: 'icon' | 'avatar'
  hasDescription?: boolean
}

/** Placeholder `ListGroup` rows; renders inside a `SkeletonGroup` and a `ListGroup`. */
export function GroupedListRowsSkeleton({ rows, leading, hasDescription = false }: RowsProps) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <Fragment key={index}>
          {index > 0 && <Separator />}
          <View className='flex-row items-center gap-3 p-4'>
            <SkeletonGroup.Item
              className={leading === 'avatar' ? 'size-10 rounded-full' : 'size-5 rounded-md'}
            />
            <View className='flex-1 gap-1.5'>
              <SkeletonGroup.Item className='h-4 w-1/2 rounded-md' />
              {hasDescription && <SkeletonGroup.Item className='h-3 w-1/3 rounded-md' />}
            </View>
          </View>
        </Fragment>
      ))}
    </>
  )
}

/** A placeholder `GroupedList`; renders inside a `SkeletonGroup`. */
export function GroupedListSkeleton(props: RowsProps) {
  return (
    <View className='mb-6'>
      <SkeletonGroup.Item className='mb-3 h-3 w-24 rounded-md' />
      <ListGroup>
        <GroupedListRowsSkeleton {...props} />
      </ListGroup>
    </View>
  )
}

/** A placeholder labelled text field; renders inside a `SkeletonGroup`. */
export function GroupedListFieldSkeleton() {
  return (
    <View className='gap-2'>
      <SkeletonGroup.Item className='h-4 w-28 rounded-md' />
      <SkeletonGroup.Item className='h-12 w-full rounded-2xl' />
    </View>
  )
}
