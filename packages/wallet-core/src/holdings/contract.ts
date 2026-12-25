import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import type { LightningBalances, LightningCustody, Msat } from '../lightning/contract'
import type { AssetId, PortfolioAsset, WalletScope } from '../wallet/types'

/**
 * A place an account's money of an asset can be: each source reads its positions on one chain on
 * its own. Adding a source fails `tsc` wherever sources are listed exhaustively.
 */
export const HOLDING_SOURCES = ['onchain', 'lightning'] as const
export type HoldingSource = (typeof HOLDING_SOURCES)[number]

/** What the account can do with a holding; each source offers the ones its position allows. */
export type HoldingAction = 'send' | 'receive' | 'topUp' | 'withdraw'

/** One source's read on one chain. `null` in `HoldingsChain.sources` = not used there. */
export type HoldingsSourceState =
  | { state: 'loading' }
  | { state: 'error'; error: string }
  /**
   * `isRefreshing`: a newer read is under way; the shown one stays until it lands. `error`: why
   * the last read failed, the shown one staying; null when it landed.
   */
  | { state: 'ready'; syncedAt: number; isRefreshing: boolean; error: string | null }

type LightningAssetAmounts = Omit<LightningBalances['assets'][number], 'assetId'>

/** An asset's money in one source; amounts in the asset's base units unless named `Msat`. */
export type HoldingPosition =
  | {
      source: 'onchain'
      amount: string
      /** The wallet's entry, with its family's details on the asset. */
      asset: PortfolioAsset
    }
  | {
      source: 'lightning'
      /** Everything the node holds of the asset: in channels, moving, and on-chain on the node. */
      amount: string
      amounts: LightningAssetAmounts
      custody: LightningCustody
      /** The node has a live channel in the asset. */
      hasChannel: boolean
      /**
       * An issued asset priced in the native asset by the provider (`LightningAsset.price`), as
       * light-app's asset card: `ratePpm` msat of the native asset per 1,000,000 msat of the
       * asset; `worth` what the position is worth in native msat (≈, rounded down). Null
       * otherwise.
       */
      price: { ratePpm: string; worth: Msat } | null
    }

/** One asset of the account on one chain, wherever its money is. */
export type Holding = {
  assetId: AssetId
  chainId: ChainId
  family: ChainFamily
  /** From the on-chain entry when the wallet holds the asset, else from the source that does. */
  symbol: string
  name: string
  decimals: number
  isNative: boolean
  /** Ready positions, in `HOLDING_SOURCES` order. */
  positions: HoldingPosition[]
  /** Sources used on the chain whose read has not landed yet: the holding may grow. */
  pending: HoldingSource[]
  /** Sources used on the chain whose read failed: the holding may lack their part. */
  failed: HoldingSource[]
  /** Base units: the sum of `positions`. */
  total: string
  /** In registry order; `send` and `receive` always. */
  actions: HoldingAction[]
}

/** A network shown, with every source's state for the account there. */
export type HoldingsChain = {
  chainId: ChainId
  family: ChainFamily
  sources: Record<HoldingSource, HoldingsSourceState | null>
}

export type AccountHoldings = {
  accountGroupId: AccountGroupId
  /** In the order of `ChainsState.selected`. */
  chains: HoldingsChain[]
  /**
   * Null until some source on some chain is ready. Then: per chain in `chains` order, the
   * wallet's assets in its order (native first), then assets only another source holds (a
   * non-zero amount).
   */
  assets: Holding[] | null
}

/** `WalletCore.holdings`. Every read needs an unlocked wallet. */
export type HoldingsService = {
  /**
   * The cached holdings at once; refreshes stale sources in the background and emits
   * `holdingsChanged` as each lands. On-chain never waits for another source.
   */
  get: (accountGroupId: AccountGroupId) => Promise<AccountHoldings>
  /** Refreshes every source now (pull to refresh) and resolves the fresh holdings. */
  refresh: (accountGroupId: AccountGroupId) => Promise<AccountHoldings>
  /**
   * How many assets the account held some of when a network was last read, also one not shown now;
   * reads nothing anew.
   */
  countHeld: (scope: WalletScope) => Promise<number>
}
