import { explorerTxUrl } from '@repo/wallet-core'

import { AddressPanel } from '@/common/AddressPanel'
import type { ChainFamilyUi } from '@/common/chain-families/chain-family-ui'

import { BitcoinNetworkForm } from './BitcoinNetworkForm'
import { BitcoinFeeDetails } from './components/BitcoinFeeDetails'
import { bitcoinDappMethods } from './dapp-methods'
import { bitcoinNetworkKindLabels } from './network-kind-labels'

const name = 'Bitcoin'

export const bitcoinUi: ChainFamilyUi<'bitcoin'> = {
  name,
  // The account's one receive address (BIP84, native SegWit).
  receiveAddressViews: (address, t) => [
    {
      value: 'address',
      label: t('On-chain'),
      content: (
        <AddressPanel
          label={t('{{family}} address', { family: name })}
          infoLabel={t('What this address is for')}
          hint={t(
            'A native SegWit address of this account. Payments to it are public on the Bitcoin network. Once a payment arrives, the next unused address takes its place.',
          )}
          address={address.address}
        />
      ),
    },
  ],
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
  // The shared asset sheet says all there is about the chain's coin.
  AssetAbout: () => null,
  // The chain's coin is the only asset, and it is always known.
  isListedAsset: asset => asset.isNative,
  NetworkForm: BitcoinNetworkForm,
  networkKindLabel: (chain, t) => bitcoinNetworkKindLabels(t)[chain.settings.network],
  dappMethods: bitcoinDappMethods,
}
