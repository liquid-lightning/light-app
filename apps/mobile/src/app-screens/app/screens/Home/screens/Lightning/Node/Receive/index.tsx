import { useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { LightningScreen } from '@/app-screens/app/components/LightningScreen'

import { NodeAssetLoader } from '../components/NodeAssetLoader'
import { NodeAddress } from './components/NodeAddress'
import { ReceiveWays } from './components/ReceiveWays'

/**
 * Money to the node's own on-chain wallet, in one asset (`assetId`): from the person's wallet, or
 * from any other to the node's address. The choice is `via` in the URL, so back returns to it.
 */
export default function NodeReceive() {
  const { t } = useTranslation()
  const { via } = useLocalSearchParams<{ via?: string }>()

  return (
    <LightningScreen title={t('Receive on the node')}>
      <NodeAssetLoader>
        {({ asset, native }) => {
          if (via === 'address') return <NodeAddress asset={asset} native={native} />

          return <ReceiveWays asset={asset} />
        }}
      </NodeAssetLoader>
    </LightningScreen>
  )
}
