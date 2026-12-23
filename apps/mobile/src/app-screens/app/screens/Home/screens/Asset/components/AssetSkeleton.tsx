import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiCardSlice } from '@/ui/UiCardSlice'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** The asset's page while the holdings read: its head, chips, total, tabs and rows. */
export function AssetSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading the asset')} className='gap-4'>
      <View className='flex-row items-center gap-3'>
        <SkeletonGroup.Item className='size-12 rounded-[13px]' />
        <View className='flex-1 gap-0.5'>
          <UiSkeleton.Line className='h-7 w-40' />
          <UiSkeleton.Line className='w-32' isSmall />
        </View>
      </View>
      <View className='flex-row flex-wrap gap-2'>
        <SkeletonGroup.Item className='h-11 w-28 rounded-full' />
        <SkeletonGroup.Item className='h-11 w-36 rounded-full' />
        <SkeletonGroup.Item className='h-11 w-32 rounded-full' />
      </View>
      <SkeletonGroup.Item className='my-1 h-12 w-44 rounded-md' />
      <SkeletonGroup.Item className='h-10 rounded-full' />
      {/* A day's label over its card of rows, as the activity list draws them. */}
      <View>
        <View className='pt-4 pb-2'>
          <UiSkeleton.Line className='w-24' />
        </View>
        <UiCardSlice isFirst isLast>
          <UiSkeleton.Rows rows={6} prefix='icon' hasDescription suffixLines={2} hasSeparators />
        </UiCardSlice>
      </View>
    </UiSkeleton>
  )
}
