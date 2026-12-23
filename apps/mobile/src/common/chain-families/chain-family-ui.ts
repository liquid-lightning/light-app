import type {
  AssetId,
  ChainFamily,
  ChainFamilyModels,
  ChainRecordOf,
  PortfolioAsset,
  ReceiveAddress,
} from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import type { ComponentType, ReactNode } from 'react'

/** A wallet method as a dapp request or a connected dapp names it. */
export type DappMethodCopy = { label: string; description: string }

/**
 * One way Receive shows a family's address: a tab when there is more than one. Known before the
 * address is, so the page's placeholder has the tabs the page gets.
 */
export type ReceiveAddressView<F extends ChainFamily> = {
  value: string
  label: string
  /** The view's panel for the account's address. */
  render: (address: ReceiveAddress<F>) => ReactNode
}

/** A family's address views, the default first. */
export type ReceiveAddressViews<F extends ChainFamily> = readonly [
  ReceiveAddressView<F>,
  ...ReceiveAddressView<F>[],
]

/**
 * What the app shows of one chain family: every product screen renders a family through this,
 * never by its name. `chainFamilyUi` holds one per family, so a new family fails to compile until
 * it has its entry.
 */
export type ChainFamilyUi<F extends ChainFamily> = {
  /** The family's name: a brand, the same in every language. */
  name: string
  /** Receive: the address kinds of the family, the default first. */
  receiveAddressViews: (t: TFunction) => ReceiveAddressViews<F>
  /** What a transfer's recipient means for the sender (Liquid: an explicit address warns). */
  RecipientDetails: ComponentType<{ details: ChainFamilyModels[F]['recipientDetails'] }>
  /** A fee speed's line: how long it takes to confirm. */
  FeeDetails: ComponentType<{ details: ChainFamilyModels[F]['feeDetails'] }>
  explorer: {
    txUrl: (chain: ChainRecordOf<F>, txid: string) => string | null
    assetUrl: (chain: ChainRecordOf<F>, assetId: AssetId) => string | null
  }
  /** The id the user reads and copies for an asset of the family; null when it has none to show. */
  shownAssetId: (assetId: AssetId) => string | null
  /** Who the family's registry names as the asset's issuer (a domain); null when none. */
  assetIssuer: (asset: PortfolioAsset<F>) => string | null
  /** Whether the asset's decimals and symbol are trustworthy. */
  isListedAsset: (asset: PortfolioAsset<F>) => boolean
  /** Adds a network of the family (no `chain`) or edits one; `familyName` is the entry's `name`. */
  NetworkForm: ComponentType<{ chain?: ChainRecordOf<F>; familyName: string }>
  /** What kind of network of the family a chain is (mainnet, testnet, a custom one). */
  networkKindLabel: (chain: ChainRecordOf<F>, t: TFunction) => string
  /** The copy of the family's wallet methods, by method id. */
  dappMethods: (t: TFunction) => Readonly<Record<string, DappMethodCopy>>
}
