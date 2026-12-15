import { router } from 'expo-router'
import { TagGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'

import { NodeAssetsLoader } from '../components/NodeAssetsLoader'
import { FaucetPanel } from './components/FaucetPanel'

/**
 * Test coins from the provider's faucet, per asset: the native asset to the node's Lightning
 * wallet, issued assets to its asset wallet (light-app `FaucetSheet`). Test networks only.
 */
export default function Faucet() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Faucet')} requiresTestNetwork>
      <NodeAssetsLoader>{assets => <FaucetView assets={assets} />}</NodeAssetsLoader>
    </LightningScreen>
  )
}

function FaucetView({ assets }: { assets: LightningDisplayAsset[] }) {
  const assetParam = useAssetIdParam()
  // The native asset comes first, as light-app's asset cards; it is the default.
  const asset = assets.find(candidate => candidate.rawAssetId === assetParam) ?? assets[0]

  return (
    <PageFrame>
      {assets.length > 1 && (
        <TagGroup
          selectionMode='single'
          selectedKeys={asset ? [asset.rawAssetId] : []}
          onSelectionChange={keys => {
            const next = assets.find(candidate => keys.has(candidate.rawAssetId))

            if (next) router.setParams({ assetId: next.rawAssetId })
          }}
        >
          <TagGroup.List>
            {assets.map(candidate => (
              <TagGroup.Item key={candidate.rawAssetId} id={candidate.rawAssetId}>
                <TagGroup.ItemLabel>{candidate.symbol}</TagGroup.ItemLabel>
              </TagGroup.Item>
            ))}
          </TagGroup.List>
        </TagGroup>
      )}
      {asset && <FaucetPanel key={asset.rawAssetId} asset={asset} />}
    </PageFrame>
  )
}
