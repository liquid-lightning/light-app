import { SkeletonGroup } from 'heroui-native'
import type { ComponentProps } from 'react'
import { View } from 'react-native'

import { UiSkeleton } from '@/ui/UiSkeleton'

/** A `UiListGroupSection` still reading: its title and its rows. Inside `UiSkeleton`. */
export default function UiListGroupSectionSkeleton(props: ComponentProps<typeof UiSkeleton.List>) {
  return (
    <View>
      <SkeletonGroup.Item className='mb-3 h-3 w-24 rounded-md' />
      <UiSkeleton.List hasSeparators suffixLines={0} {...props} />
    </View>
  )
}
