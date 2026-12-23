import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiSkeleton } from '@/ui/UiSkeleton'

/** The transaction's page while its transaction is read: the head, the facts and the explorer link. */
export function TransactionSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading the transaction')}>
      <View className='items-center'>
        <SkeletonGroup.Item className='size-16 rounded-full' />
        <UiSkeleton.Line className='mt-3.5 w-48' />
        <SkeletonGroup.Item className='mt-1.5 h-[54px] w-44 rounded-lg' />
        <View className='mt-3 flex-row items-center gap-2'>
          <SkeletonGroup.Item className='h-6 w-20 rounded-full' />
          <UiSkeleton.Line className='w-24' isSmall />
        </View>
      </View>
      <UiSkeleton.List rows={3} hasSeparators />
      <UiSkeleton.Line className='w-32 self-center' />
    </UiSkeleton>
  )
}
