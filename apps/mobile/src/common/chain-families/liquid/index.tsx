import { explorerPageUrl, explorerTxUrl } from '@repo/wallet-core'
import { WavesIcon } from 'lucide-react-native'

import type { ChainFamilyUi } from '@/common/chain-families/chain-family-ui'
import { assetReference } from '@/helpers/caip'

import { LiquidFeeDetails } from './components/LiquidFeeDetails'
import { LiquidRecipientDetails } from './components/LiquidRecipientDetails'
import { liquidDappMethods } from './dapp-methods'
import { isListedLiquidAsset } from './is-listed-liquid-asset'
import { knownLiquidAssets } from './known-assets'
import { LiquidNetworkForm } from './LiquidNetworkForm'

export const liquidUi: ChainFamilyUi<'liquid'> = {
  name: 'Liquid',
  Icon: WavesIcon,
  RecipientDetails: LiquidRecipientDetails,
  FeeDetails: LiquidFeeDetails,
  explorer: {
    txUrl: explorerTxUrl,
    // The explorer names an asset by its hex id.
    assetUrl: (chain, assetId) => explorerPageUrl(chain, `asset/${assetReference(assetId)}`),
  },
  // The asset's hex id, as explorers and other wallets name it.
  shownAssetId: assetReference,
  // The registry's entity: the domain its issuer proved it controls.
  assetIssuer: asset => asset.details.issuerDomain,
  knownAssets: knownLiquidAssets,
  nativeSymbol: 'L-BTC',
  isListedAsset: isListedLiquidAsset,
  NetworkForm: LiquidNetworkForm,
  serverUrl: chain => chain.settings.backend.url,
  dappMethods: liquidDappMethods,
}
