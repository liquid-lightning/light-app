import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainRecord } from '../chains/ChainRecord'
import type { AssetId } from '../wallet/types'
import {
  type AccountHoldings,
  HOLDING_SOURCES,
  type Holding,
  type HoldingAction,
  type HoldingSource,
  type HoldingsChain,
} from './contract'
import type { AssetPositions, HoldingAsset, HoldingsSources, SourceReads } from './holdingsSource'

/** Each source's read on one chain. */
export type ChainReads = { chain: ChainRecord; reads: SourceReads }

// Send and receive serve every source, so every holding has them.
const ALWAYS: readonly HoldingAction[] = ['send', 'receive']

// light-app names an asset no source describes by its id's start and end.
const UNLISTED_ID_HEAD = 6
const UNLISTED_ID_TAIL = 5

/** `id` as its first `head` and last `tail` characters around an ellipsis; a short id whole. */
function shortId(id: string, head: number, tail: number): string {
  if (id.length <= head + tail + 1) return id

  return `${id.slice(0, head)}…${id.slice(-tail)}`
}

/**
 * An asset no source describes: its CAIP-19 reference (`<chainId>/<namespace>:<reference>`, a
 * Liquid asset's hex id) shortened, counted in base units.
 */
function unlistedAsset(assetId: AssetId): HoldingAsset {
  const reference = assetId.slice(assetId.lastIndexOf(':') + 1)

  return {
    decimals: 0,
    isNative: false,
    name: reference,
    symbol: shortId(reference, UNLISTED_ID_HEAD, UNLISTED_ID_TAIL),
  }
}

type AssetEntry = {
  positions: AssetPositions
  /** Each source's word on the asset, read in `HOLDING_SOURCES` order. */
  assets: { [S in HoldingSource]?: HoldingAsset | null }
}

/** The source's ready positions added to `entries`; `shows` takes the ids that show. */
function collect<S extends HoldingSource>(
  source: S,
  read: SourceReads[S],
  entries: Map<AssetId, AssetEntry>,
  shows: Set<AssetId>,
  listsCatalog: boolean,
): void {
  if (read?.state.state !== 'ready') return

  for (const { asset, assetId, isEmpty, position } of read.positions) {
    const entry = entries.get(assetId) ?? { assets: {}, positions: {} }

    // `S`'s own position under `S`; TypeScript cannot write a generic key of an optional map.
    entry.positions[source] = position as AssetPositions[S]
    entry.assets[source] = asset
    entries.set(assetId, entry)

    if (listsCatalog || !isEmpty) shows.add(assetId)
  }
}

/** What the source offers on an asset it holds. */
function actionsOf<S extends HoldingSource>(
  sources: HoldingsSources,
  source: S,
  positions: AssetPositions,
): HoldingAction[] {
  const position = positions[source]

  return position ? sources[source].actions(position, positions) : []
}

/**
 * The account's holdings from each chain's source reads: per chain, assets of the catalog
 * sources in their order (the wallet's, native first), then assets only another source holds,
 * with an amount. Metadata from the first source in `HOLDING_SOURCES` order that describes the
 * asset; else its shortened id.
 */
export function mergeHoldings(
  accountGroupId: AccountGroupId,
  chainReads: readonly ChainReads[],
  sources: HoldingsSources,
): AccountHoldings {
  const chains: HoldingsChain[] = chainReads.map(({ chain, reads }) => ({
    chainId: chain.id,
    family: chain.family,
    sources: Object.fromEntries(
      HOLDING_SOURCES.map(source => [source, reads[source]?.state ?? null]),
    ) as HoldingsChain['sources'],
  }))
  const isAnyReady = chains.some(chain =>
    HOLDING_SOURCES.some(source => chain.sources[source]?.state === 'ready'),
  )

  if (!isAnyReady) return { accountGroupId, assets: null, chains }

  // Catalog sources first, so their order leads.
  const collectOrder = [
    ...HOLDING_SOURCES.filter(source => sources[source].listsCatalog),
    ...HOLDING_SOURCES.filter(source => !sources[source].listsCatalog),
  ]

  const assets = chainReads.flatMap(({ chain, reads }): Holding[] => {
    const entries = new Map<AssetId, AssetEntry>()
    const shows = new Set<AssetId>()

    for (const source of collectOrder) {
      collect(source, reads[source], entries, shows, sources[source].listsCatalog)
    }

    const pending = HOLDING_SOURCES.filter(source => reads[source]?.state.state === 'loading')
    const failed = HOLDING_SOURCES.filter(source => reads[source]?.state.state === 'error')

    return [...entries].flatMap(([assetId, entry]): Holding[] => {
      if (!shows.has(assetId)) return []

      const positions = HOLDING_SOURCES.flatMap(source => entry.positions[source] ?? [])
      const asset =
        HOLDING_SOURCES.map(source => entry.assets[source]).find(described => described) ??
        unlistedAsset(assetId)
      const actions = new Set([
        ...ALWAYS,
        ...HOLDING_SOURCES.flatMap(source => actionsOf(sources, source, entry.positions)),
      ])

      return [
        {
          ...asset,
          actions: [...actions],
          assetId,
          chainId: chain.id,
          failed,
          family: chain.family,
          pending,
          positions,
          total: positions.reduce((sum, position) => sum + BigInt(position.amount), 0n).toString(),
        },
      ]
    })
  })

  return { accountGroupId, assets, chains }
}
