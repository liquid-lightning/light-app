import type { PortfolioService } from '../../portfolio/createPortfolioService'
import type { PortfolioSnapshot, WalletScope } from '../../wallet/types'
import type { HoldingsSourceAdapter, SourceRead } from '../holdingsSource'

export type OnchainHoldingsSourceDependencies = {
  portfolio: Pick<PortfolioService, 'get' | 'refresh'> & {
    /** Runs `listener` each time a scope's snapshot changed or is to be read again. */
    onChanged: (listener: (scope: WalletScope) => void) => () => void
  }
}

/** A snapshot as the source reads it: ready once a sync produced data, which a failure keeps. */
function readOf({ data, error, isSyncing, syncedAt }: PortfolioSnapshot): SourceRead<'onchain'> {
  if (data && syncedAt !== null) {
    return {
      positions: data.assets.map(asset => ({
        asset: {
          decimals: asset.decimals,
          isNative: asset.isNative,
          name: asset.name,
          symbol: asset.symbol,
        },
        assetId: asset.assetId,
        isEmpty: BigInt(asset.amount) === 0n,
        position: { amount: asset.amount, asset, source: 'onchain' },
      })),
      state: { error, isRefreshing: isSyncing, state: 'ready', syncedAt },
    }
  }

  return { positions: [], state: error === null ? { state: 'loading' } : { error, state: 'error' } }
}

/**
 * The wallet's own funds on every chain, over the portfolio service: its cached snapshot and its
 * background sync. The wallet's list is the chain's catalog, native asset first.
 */
export function createOnchainHoldingsSource({
  portfolio,
}: OnchainHoldingsSourceDependencies): HoldingsSourceAdapter<'onchain'> {
  return {
    // Moving on-chain funds is send and receive, which every holding has.
    actions: () => [],
    get: async ({ accountGroupId, chain }) =>
      readOf(await portfolio.get({ accountGroupId, chainId: chain.id })),
    listsCatalog: true,
    onChanged: portfolio.onChanged,
    refresh: async ({ accountGroupId, chain }) =>
      readOf(await portfolio.refresh({ accountGroupId, chainId: chain.id })),
  }
}
