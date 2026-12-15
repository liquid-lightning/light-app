import { SkeletonGroup } from 'heroui-native'
import { View } from 'react-native'

type Props = {
  rows: number
  accessibilityLabel: string
}

/** Activity rows still loading, shaped like `ActivityRow`: icon, title and description, amount. */
export function ActivityRowsSkeleton({ rows, accessibilityLabel }: Props) {
  return (
    <SkeletonGroup accessibilityLabel={accessibilityLabel}>
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} className='flex-row items-center gap-3 p-4'>
          <SkeletonGroup.Item className='size-5 rounded-full' />
          <View className='flex-1 gap-1.5'>
            <SkeletonGroup.Item className='h-4 w-1/2 rounded-md' />
            <SkeletonGroup.Item className='h-3 w-1/3 rounded-md' />
          </View>
          <SkeletonGroup.Item className='h-4 w-16 rounded-md' />
        </View>
      ))}
    </SkeletonGroup>
  )
}
