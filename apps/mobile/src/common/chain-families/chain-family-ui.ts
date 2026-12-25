import type {
  AssetId,
  ChainFamily,
  ChainFamilyModels,
  ChainRecordOf,
  PortfolioAsset,
} from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import type { LucideIcon } from 'lucide-react-native'
import type { ComponentType } from 'react'

/** A wallet method as a dapp request or a connected dapp names it. */
export type DappMethodCopy = { label: string; description: string }

/** An asset the app itself vouches for, by its id on its network. */
export type KnownAsset = {
  assetId: AssetId
  symbol: string
  /**
   * The token it is, the same word on every network its issuer names: their amounts are one
   * balance. None for a test coin, which is worth nothing and is never a real one.
   */
  token?: string
}

/**
 * What the app shows of one chain family: every product screen renders a family through this,
 * never by its name. `chainFamilyUi` holds one per family, so a new family fails to compile until
 * it has its entry.
 */
export type ChainFamilyUi<F extends ChainFamily> = {
  /** The family's name: a brand, the same in every language. */
  name: string
  /** The family's mark, where its networks are listed. */
  Icon: LucideIcon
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
  /** The issued assets the app vouches for; the family's native coins need no entry. */
  knownAssets: readonly KnownAsset[]
  /** Its networks' own coin, which no issued asset may pass for. */
  nativeSymbol: string
  /** Whether the asset's decimals and symbol are trustworthy. */
  isListedAsset: (asset: PortfolioAsset<F>) => boolean
  /** Adds a network of the family (no `chain`) or edits one; `familyName` is the entry's `name`. */
  NetworkForm: ComponentType<{ chain?: ChainRecordOf<F>; familyName: string }>
  /** The server the wallet reads the chain from. */
  serverUrl: (chain: ChainRecordOf<F>) => string
  /** The copy of the family's wallet methods, by method id. */
  dappMethods: (t: TFunction) => Readonly<Record<string, DappMethodCopy>>
}
