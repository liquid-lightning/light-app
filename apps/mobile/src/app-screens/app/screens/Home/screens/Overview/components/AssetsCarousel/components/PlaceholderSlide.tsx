import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiSkeleton } from '@/ui/UiSkeleton'

import { AssetGauge, gaugeHeightOf } from './AssetGauge'

type Props = {
  /** The gauge's width. */
  width: number
}

/** A network's slide while its wallet syncs: the empty gauge, the amount's place inside it. */
export function PlaceholderSlide({ width }: Props) {
  const { t } = useTranslation()

  return (
    <View className='items-center'>
      <View style={{ width, height: gaugeHeightOf(width) }}>
        <AssetGauge width={width} walletShare={null} />
        {/* As tall as the amount's line. */}
        <View className='absolute inset-x-0 bottom-0 h-[54px] items-center justify-center'>
          <UiSkeleton label={t('Syncing…')}>
            <SkeletonGroup.Item className='h-9 w-40 rounded-lg' />
          </UiSkeleton>
        </View>
      </View>
    </View>
  )
}
