import { explorerTxUrl } from '@repo/wallet-core'
import { BitcoinIcon } from 'lucide-react-native'

import type { ChainFamilyUi } from '@/common/chain-families/chain-family-ui'

import { BitcoinNetworkForm } from './BitcoinNetworkForm'
import { BitcoinFeeDetails } from './components/BitcoinFeeDetails'
import { bitcoinDappMethods } from './dapp-methods'

export const bitcoinUi: ChainFamilyUi<'bitcoin'> = {
  name: 'Bitcoin',
  Icon: BitcoinIcon,
  // A Bitcoin recipient carries nothing the sender must be told about.
  RecipientDetails: () => null,
  FeeDetails: BitcoinFeeDetails,
  explorer: {
    txUrl: explorerTxUrl,
    // The chain's coin is its only asset: the explorer has no page for it.
    assetUrl: () => null,
  },
  // The chain's coin is its only asset: it has no id to tell it apart.
  shownAssetId: () => null,
  // Bitcoin's only asset has no issuer.
  assetIssuer: () => null,
  knownAssets: [],
  nativeSymbol: 'BTC',
  // The chain's coin is the only asset, and it is always known.
  isListedAsset: asset => asset.isNative,
  NetworkForm: BitcoinNetworkForm,
  serverUrl: chain => chain.settings.esploraUrl,
  dappMethods: bitcoinDappMethods,
}
