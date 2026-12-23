import { useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { MoveLoader } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveLoader'

import { MoveToWallet } from './components/MoveToWallet'
import { TopUpNode } from './components/TopUpNode'

/**
 * Money between the wallet and the node's on-chain wallet, one way per visit: `direction` `out`
 * brings it back to the wallet, anything else tops the node up. `assetId` names the asset, the
 * chain's coin unless it is one Lightning moves.
 */
export default function Move() {
  const { t } = useTranslation()
  const { direction } = useLocalSearchParams<'/lightning/[chainId]/move'>()
  const assetId = useAssetIdParam()
  const isOut = direction === 'out'

  return (
    <LightningScreen title={isOut ? t('Move to wallet') : t('Top up your node')}>
      <MoveLoader>
        {({ assets, inWallet, native }) => {
          const asset = assets.find(candidate => candidate.assetId === assetId) ?? native

          return isOut ? (
            <MoveToWallet asset={asset} native={native} />
          ) : (
            <TopUpNode asset={asset} native={native} inWallet={inWallet[asset.assetId] ?? '0'} />
          )
        }}
      </MoveLoader>
    </LightningScreen>
  )
}
