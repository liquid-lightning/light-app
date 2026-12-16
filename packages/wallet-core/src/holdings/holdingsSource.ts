import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainRecord } from '../chains/ChainRecord'
import type { AssetId, WalletScope } from '../wallet/types'
import type {
  Holding,
  HoldingAction,
  HoldingPosition,
  HoldingSource,
  HoldingsSourceState,
} from './contract'

/** One account on one chain, the chain already resolved: what a source reads. */
export type HoldingsScope = { accountGroupId: AccountGroupId; chain: ChainRecord }

/** What a source says of an asset, for showing it. */
export type HoldingAsset = Pick<Holding, 'symbol' | 'name' | 'decimals' | 'isNative'>

export type PositionOf<S extends HoldingSource> = Extract<HoldingPosition, { source: S }>

/** An asset's position in each source that holds it. */
export type AssetPositions = { [S in HoldingSource]?: PositionOf<S> }

/** One asset's money in source `S`, as the source read it. */
export type SourcePosition<S extends HoldingSource> = {
  assetId: AssetId
  position: PositionOf<S>
  /** The source's own word on the asset; null when it knows only the asset's id. */
  asset: HoldingAsset | null
  /** Holds nothing of the asset, down to the smallest amount the source counts. */
  isEmpty: boolean
}

/** A source's read on one chain: its state, and its positions once ready (else none). */
export type SourceRead<S extends HoldingSource> = {
  state: HoldingsSourceState
  positions: SourcePosition<S>[]
}

/** Each source's read on one chain; null where the account does not use the source. */
export type SourceReads = { [S in HoldingSource]: SourceRead<S> | null }

/**
 * Where an account's money of an asset can be, on one chain at a time. Each source caches its own
 * reads and refreshes them on its own schedule.
 */
export type HoldingsSourceAdapter<S extends HoldingSource> = {
  /**
   * Whether every asset the source reads shows, even one it holds none of: the chain's catalog
   * (the wallet's own list). Otherwise only an asset it holds some of shows.
   */
  listsCatalog: boolean
  /**
   * The cached read at once, null when the account does not use the source on the chain. Starts a
   * refresh in the background when the read is stale.
   */
  get: (scope: HoldingsScope) => Promise<SourceRead<S> | null>
  /** Reads now and resolves the fresh read; null when the source is not used there. */
  refresh: (scope: HoldingsScope) => Promise<SourceRead<S> | null>
  /** What the source offers on an asset it holds, given each source's position in the asset. */
  actions: (position: PositionOf<S>, positions: AssetPositions) => HoldingAction[]
  /**
   * Runs `listener` whenever the source's read of a scope changed or may have: a read landed
   * (background ones included), or the source's data changed. Returns the unsubscribe.
   */
  onChanged: (listener: (scope: WalletScope) => void) => () => void
  /** Set by a source keeping reads of its own: forgets all of them (the wallet locked). */
  clear?: () => void
  /** Set by a source keeping reads of its own: forgets those of a removed account group. */
  purgeAccount?: (accountGroupId: AccountGroupId) => void
}

/** One adapter per source: adding a source to `HOLDING_SOURCES` fails here until it has one. */
export type HoldingsSources = { [S in HoldingSource]: HoldingsSourceAdapter<S> }
