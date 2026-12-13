import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { PortfolioSnapshot } from '../../../accounts/types'
import { createPortfolioSyncEngine } from '../../../portfolio/createPortfolioSyncEngine'
import {
  createMemoryPortfolioSnapshotStore,
  type PersistedPortfolioSnapshot,
} from '../../../portfolio/portfolioSnapshotStore'
import { createMemoryScanTargetStore } from '../../../portfolio/scanTargetStore'
import type { Clock, Logger } from '../../../ports'
import type { LiquidChainGroup, LiquidScanTarget } from '../contract'
import type { LiquidAccounts } from './accounts'

const portfolioKey = (accountGroupId: string, chainId: string) => `${accountGroupId}::${chainId}`

/** The Liquid portfolio of the selected account (was the extension's `liquidPortfolio` background). */
export type LiquidPortfolioService = {
  /** The cached snapshot; starts a sync in the background when the last one is stale. */
  getPortfolio: () => Promise<PortfolioSnapshot>
  /** Syncs now (pull to refresh) and resolves the fresh snapshot. */
  refreshPortfolio: () => Promise<PortfolioSnapshot>
  /**
   * Rescans the portfolio scanned last unless it was tried within the last minute (5 s after a
   * failure), without resolving the account again. The app calls it on an interval while it is
   * foregrounded and unlocked; nothing schedules it. A no-op before the first scan and after a lock.
   */
  refreshIfStale: () => Promise<void>
  /** Drops the snapshots of a removed account group. */
  purgeAccountPortfolio: (accountGroupId: AccountGroupId) => Promise<void>
  /** The stored snapshot of one account on one chain, for dapp requests. */
  readSnapshot: (
    accountGroupId: string,
    chainId: string,
  ) => Promise<PersistedPortfolioSnapshot | null>
  /** Forgets the scan target (its descriptor carries the master blinding key); runs on lock. */
  forgetScanTarget: () => Promise<void>
}

export type LiquidPortfolioDependencies = {
  accounts: LiquidAccounts
  chainGroup: LiquidChainGroup
  clock: Clock
  logger: Logger
}

export function createLiquidPortfolio({
  accounts,
  chainGroup,
  clock,
  logger,
}: LiquidPortfolioDependencies): LiquidPortfolioService {
  const { accountRuntime } = chainGroup
  const snapshotStore = createMemoryPortfolioSnapshotStore()
  const scanTargetStore = createMemoryScanTargetStore<LiquidScanTarget>()
  const sync = createPortfolioSyncEngine(
    async () => {
      const { accountGroupId, chainId, input } = await accounts.selected()
      const key = portfolioKey(accountGroupId, chainId)

      return {
        key,
        scan: async () => {
          const target = await accountRuntime.resolveScanTarget(input)
          void scanTargetStore.save(key, target)

          return accountRuntime.scanPortfolio(target)
        },
      }
    },
    { clock, logger, store: snapshotStore },
  )

  return {
    forgetScanTarget: () => scanTargetStore.clear(),
    getPortfolio: () => sync.getSnapshot(),
    async purgeAccountPortfolio(accountGroupId) {
      await snapshotStore.removeForAccountGroup(accountGroupId)
      await scanTargetStore.clear()
    },
    readSnapshot: (accountGroupId, chainId) =>
      snapshotStore.load(portfolioKey(accountGroupId, chainId)),
    async refreshIfStale() {
      const active = await scanTargetStore.load()

      if (!active) return

      await sync.syncTarget({
        key: active.key,
        scan: () => accountRuntime.scanPortfolio(active.target),
      })
    },
    refreshPortfolio: () => sync.refresh(),
  }
}
