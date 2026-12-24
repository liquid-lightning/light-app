import { router } from 'expo-router'
import { SkeletonGroup, TagGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { NodeAssetsFailed, NodeAssetsLoader } from '@/app-screens/app/components/NodeAssetsLoader'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { FaucetPanel, FaucetPanelSkeleton } from './components/FaucetPanel'

/**
 * Test coins from the provider's faucet, per asset: the native asset to the node's Lightning
 * wallet, issued assets to its asset wallet (light-app `FaucetSheet`). Test networks only.
 */
export default function Faucet() {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()

  return (
    <LightningScreen title={t('Faucet')} subtitle={chain.name} requiresTestNetwork>
      <NodeAssetsLoader>
        {({ assets, isError, refetch }) => {
          if (assets === undefined && isError) return <NodeAssetsFailed onRetry={refetch} />

          if (assets === undefined) {
            return (
              <UiPage scrollEnabled={false}>
                <UiSkeleton label={t('Loading faucet…')}>
                  <FaucetSkeleton />
                </UiSkeleton>
              </UiPage>
            )
          }

          return <FaucetView assets={assets} />
        }}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}

/** The faucet page while the node's assets load: the asset tags and the first asset's faucet. */
function FaucetSkeleton() {
  return (
    <>
      <View className='flex-row gap-2'>
        <SkeletonGroup.Item className='h-8 w-16 rounded-full' />
        <SkeletonGroup.Item className='h-8 w-16 rounded-full' />
      </View>
      <FaucetPanelSkeleton />
    </>
  )
}

function FaucetView({ assets }: { assets: LightningDisplayAsset[] }) {
  const assetParam = useAssetIdParam()
  // The native asset comes first, as light-app's asset cards; it is the default.
  const asset = assets.find(candidate => candidate.assetId === assetParam) ?? assets[0]

  return (
    <UiPage isKeyboardAware>
      {assets.length > 1 && (
        <TagGroup
          selectionMode='single'
          selectedKeys={asset ? [asset.assetId] : []}
          onSelectionChange={keys => {
            const next = assets.find(candidate => keys.has(candidate.assetId))

            if (next) router.setParams({ assetId: next.assetId })
          }}
        >
          <TagGroup.List>
            {assets.map(candidate => (
              <TagGroup.Item key={candidate.assetId} id={candidate.assetId}>
                <TagGroup.ItemLabel>{candidate.symbol}</TagGroup.ItemLabel>
              </TagGroup.Item>
            ))}
          </TagGroup.List>
        </TagGroup>
      )}
      {asset && <FaucetPanel key={asset.assetId} asset={asset} />}
    </UiPage>
  )
}
