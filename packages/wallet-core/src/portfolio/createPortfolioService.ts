import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { Clock, Logger } from '../ports'
import type { PortfolioData, PortfolioSnapshot, WalletScope } from '../wallet/types'
import { createPortfolioSyncEngine, type PortfolioSyncTarget } from './createPortfolioSyncEngine'
import { portfolioKey, type PortfolioSnapshotStore } from './portfolioSnapshotStore'

/** The portfolio of one account on one chain, of any family. */
export type PortfolioService = {
  /** The cached snapshot; starts a sync in the background when the last one is stale. */
  get: (scope: WalletScope) => Promise<PortfolioSnapshot>
  /** Syncs now (pull to refresh) and resolves the fresh snapshot. */
  refresh: (scope: WalletScope) => Promise<PortfolioSnapshot>
  /**
   * Rescans unless it was tried within the last minute (5 s after a failure). The app calls it
   * on an interval while it is foregrounded and unlocked; nothing schedules it. A no-op for a
   * scope not scanned since the last unlock.
   */
  refreshIfStale: (scope: WalletScope) => Promise<void>
}

export type PortfolioServiceDependencies = {
  clock: Clock
  logger: Logger
  /** The scan of the scope's portfolio; rejects for a scope that cannot be scanned (locked). */
  resolveScan: (scope: WalletScope) => Promise<() => Promise<PortfolioData>>
  store: PortfolioSnapshotStore
}

export function createPortfolioService({
  clock,
  logger,
  resolveScan,
  store,
}: PortfolioServiceDependencies): PortfolioService & {
  /** Drops the snapshots of a removed account group. */
  purgeAccount: (accountGroupId: AccountGroupId) => Promise<void>
  /** Forgets which scopes were scanned, so nothing rescans while locked. */
  forgetScanned: () => void
  /**
   * Runs `listener` each time a scope's snapshot changed or is to be read again: a sync of it
   * settled, background ones included, or it was outdated. Returns the unsubscribe.
   */
  onChanged: (listener: (scope: WalletScope) => void) => () => void
  /**
   * The scope's coins moved, or the chain was read past its snapshot: the next `get` syncs, the
   * throttle notwithstanding.
   */
  outdate: (scope: WalletScope) => void
} {
  const sync = createPortfolioSyncEngine({ clock, logger, store })
  const scanned = new Set<string>()
  const listeners = new Set<(scope: WalletScope) => void>()

  const changed = (scope: WalletScope) => {
    for (const listener of listeners) listener(scope)
  }

  const targetOf = async (scope: WalletScope): Promise<PortfolioSyncTarget> => {
    const key = portfolioKey(scope)
    const scan = await resolveScan(scope)

    return {
      onSettled: () => changed(scope),
      scan: () => {
        scanned.add(key)

        return scan()
      },
      scope,
    }
  }

  return {
    forgetScanned: () => scanned.clear(),
    get: async scope => sync.getSnapshot(await targetOf(scope)),
    onChanged(listener) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
    outdate(scope) {
      sync.outdate(scope)
      changed(scope)
    },
    async purgeAccount(accountGroupId) {
      await store.removeForAccountGroup(accountGroupId)

      for (const key of scanned) {
        if (key.startsWith(portfolioKey({ accountGroupId, chainId: '' }))) scanned.delete(key)
      }
    },
    refresh: async scope => sync.refresh(await targetOf(scope)),
    async refreshIfStale(scope) {
      if (!scanned.has(portfolioKey(scope))) return

      await sync.syncTarget(await targetOf(scope))
    },
  }
}
