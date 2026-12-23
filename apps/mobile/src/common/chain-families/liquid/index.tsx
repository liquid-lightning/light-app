import { explorerPageUrl, explorerTxUrl } from '@repo/wallet-core'

import { AddressPanel } from '@/common/AddressPanel'
import type { ChainFamilyUi } from '@/common/chain-families/chain-family-ui'
import { assetReference } from '@/helpers/caip'

import { LiquidFeeDetails } from './components/LiquidFeeDetails'
import { LiquidRecipientDetails } from './components/LiquidRecipientDetails'
import { liquidDappMethods } from './dapp-methods'
import { isListedLiquidAsset } from './is-listed-liquid-asset'
import { LiquidNetworkForm } from './LiquidNetworkForm'
import { liquidNetworkKindLabels } from './network-kind-labels'

export const liquidUi: ChainFamilyUi<'liquid'> = {
  name: 'Liquid',
  // Confidential (the default) and explicit.
  receiveAddressViews: t => [
    {
      value: 'confidential',
      label: t('Confidential'),
      render: address => (
        <AddressPanel
          label={t('Confidential address')}
          infoLabel={t('What confidential address is for')}
          hint={t(
            'A private address. Only this wallet can see the amounts and assets sent here. Once a payment arrives, the next unused address takes its place.',
          )}
          address={address.address}
        />
      ),
    },
    {
      value: 'explicit',
      label: t('Explicit'),
      render: address => (
        <AddressPanel
          label={t('Explicit address')}
          infoLabel={t('What explicit address is for')}
          hint={t(
            'A public address. Anyone can see the amounts and assets sent here. This address never changes.',
          )}
          address={address.details.explicitAddress}
        />
      ),
    },
  ],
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
  isListedAsset: isListedLiquidAsset,
  NetworkForm: LiquidNetworkForm,
  networkKindLabel: (chain, t) => liquidNetworkKindLabels(t)[chain.settings.network],
  dappMethods: liquidDappMethods,
}
