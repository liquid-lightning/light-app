import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { NodeAssetsFailed, NodeAssetsLoader } from '../components/NodeAssetsLoader'
import { RouteCheckForm } from './components/RouteCheckForm'

/** A dry run of routing a payment between two nodes (light-app `CheckRouteSheet`). */
export default function RouteCheck() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Check route')}>
      <NodeAssetsLoader>
        {({ assets, isError, refetch }) => {
          if (assets === undefined && isError) return <NodeAssetsFailed onRetry={refetch} />

          if (assets === undefined) {
            return (
              <UiPage scrollEnabled={false}>
                <UiSkeleton label={t('Loading the node wallet')}>
                  <RouteCheckSkeleton />
                </UiSkeleton>
              </UiPage>
            )
          }

          const nativeAsset = assets.find(asset => asset.isNative)

          // Routes carry the native asset only; a node always lists it.
          return nativeAsset && <RouteCheckForm nativeAsset={nativeAsset} />
        }}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}

/** The route check form while the node's assets load: its toggle, fields and Check. */
function RouteCheckSkeleton() {
  return (
    <>
      <View className='flex-row items-center gap-3'>
        <View className='flex-1'>
          <UiSkeleton.Line className='w-1/3' />
          <UiSkeleton.Line className='w-2/3' isSmall />
        </View>
        <SkeletonGroup.Item className='h-7 w-12 rounded-full' />
      </View>
      <UiSkeleton.Field />
      {[0, 1].map(index => (
        <View key={index} className='flex-row gap-3'>
          <View className='flex-1'>
            <UiSkeleton.Field />
          </View>
          <View className='w-32'>
            <UiSkeleton.Field />
          </View>
        </View>
      ))}
      <UiSkeleton.Button />
    </>
  )
}
