import { Card, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiSkeleton } from '@/ui/UiSkeleton'

type Props = {
  /** Whether the slides keep a row for a Lightning chip, so the placeholder draws one too. */
  hasLightning: boolean
}

/** A network's slide while its wallet syncs: the token card's shape, filling the slide. */
export function PlaceholderSlide({ hasLightning }: Props) {
  const { t } = useTranslation()

  return (
    <Card className='flex-1'>
      <UiSkeleton label={t('Syncing…')} className='gap-0'>
        {/* The avatar, symbol and name, as tall as `Card.Title` over `Card.Description`. */}
        <View className='flex-row items-center gap-3'>
          <SkeletonGroup.Item className='size-10 rounded-full' />
          <View className='flex-1'>
            <View className='h-7 justify-center'>
              <SkeletonGroup.Item className='h-4 w-16 rounded-md' />
            </View>
            <View className='h-6 justify-center'>
              <SkeletonGroup.Item className='h-3 w-28 rounded-md' />
            </View>
          </View>
        </View>
        {/* The total, as tall as its headline line, then the Lightning chip's row. */}
        <View className='gap-3 pt-3'>
          <View className='h-9 justify-center'>
            <SkeletonGroup.Item className='h-7 w-2/3 rounded-md' />
          </View>
          {hasLightning && (
            <View className='h-6 justify-center'>
              <SkeletonGroup.Item className='h-5 w-20 rounded-full' />
            </View>
          )}
        </View>
      </UiSkeleton>
    </Card>
  )
}
