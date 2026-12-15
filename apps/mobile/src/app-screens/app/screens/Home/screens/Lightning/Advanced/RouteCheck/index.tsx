import { useTranslation } from 'react-i18next'

import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'

import { NodeAssetsLoader } from '../components/NodeAssetsLoader'
import { RouteCheckForm } from './components/RouteCheckForm'

/** A dry run of routing a payment between two nodes (light-app `CheckRouteSheet`). */
export default function RouteCheck() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Check route')}>
      <NodeAssetsLoader>
        {assets => {
          const nativeAsset = assets.find(asset => asset.isNative)

          // Routes carry the native asset only; a node always lists it.
          return nativeAsset && <RouteCheckForm nativeAsset={nativeAsset} />
        }}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}
