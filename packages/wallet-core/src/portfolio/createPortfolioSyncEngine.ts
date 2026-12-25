import type { Clock, Logger } from '../ports'
import type { PortfolioData, PortfolioSnapshot, WalletScope } from '../wallet/types'
import { portfolioKey, type PortfolioSnapshotStore } from './portfolioSnapshotStore'

export type PortfolioSyncTarget = {
  scope: WalletScope
  scan: () => Promise<PortfolioData>
  /** Runs once a sync of the target settled, its snapshot updated (fresh data or the error). */
  onSettled?: () => void
}

export type PortfolioSyncEngine = {
  /** The cached snapshot of `target`; starts a sync in the background when it is stale. */
  getSnapshot: (target: PortfolioSyncTarget) => Promise<PortfolioSnapshot>
  /** The scope's coins moved since its last sync: the next read syncs, whenever the last one was. */
  outdate: (scope: WalletScope) => void
  /** Syncs `target` now and resolves its fresh snapshot. */
  refresh: (target: PortfolioSyncTarget) => Promise<PortfolioSnapshot>
  /**
   * Syncs `target` unless it was tried within the throttle window, and resolves its snapshot
   * once that sync settles.
   */
  syncTarget: (target: PortfolioSyncTarget) => Promise<PortfolioSnapshot>
}

export type PortfolioSyncEngineDependencies = {
  clock: Clock
  logger: Logger
  store?: PortfolioSnapshotStore
}

type CacheEntry = {
  data: PortfolioData | null
  error: string | null
  hydrated: boolean
  inFlight: boolean
  inFlightSync: Promise<void> | null
  /** Outdated while a sync ran, which may have read the chain before. */
  isOutdated: boolean
  lastAttemptAt: number | null
  syncedAt: number | null
}

const MIN_SYNC_INTERVAL_MS = 60_000
const RETRY_AFTER_FAILURE_MS = 5_000

function snapshotOf(entry: CacheEntry): PortfolioSnapshot {
  return {
    data: entry.data,
    error: entry.error,
    isSyncing: entry.inFlight,
    syncedAt: entry.syncedAt,
  }
}

export function createPortfolioSyncEngine({
  clock,
  logger,
  store,
}: PortfolioSyncEngineDependencies): PortfolioSyncEngine {
  const cache = new Map<string, CacheEntry>()

  const ensureEntry = (key: string): CacheEntry => {
    const existing = cache.get(key)

    if (existing) return existing

    const entry: CacheEntry = {
      data: null,
      error: null,
      hydrated: false,
      inFlight: false,
      inFlightSync: null,
      isOutdated: false,
      lastAttemptAt: null,
      syncedAt: null,
    }
    cache.set(key, entry)

    return entry
  }

  const hydrate = async (scope: WalletScope, entry: CacheEntry): Promise<void> => {
    if (entry.hydrated || !store) return

    entry.hydrated = true

    if (entry.data !== null) return

    const persisted = await store.load(scope)

    if (persisted && entry.data === null) {
      entry.data = persisted.data
      entry.syncedAt = persisted.syncedAt
    }
  }

  const runSync = (target: PortfolioSyncTarget, options?: { force?: boolean }): Promise<void> => {
    const key = portfolioKey(target.scope)
    const entry = ensureEntry(key)

    if (entry.inFlightSync) return entry.inFlightSync

    if (
      !options?.force &&
      entry.lastAttemptAt !== null &&
      clock.now() - entry.lastAttemptAt <
        (entry.error === null ? MIN_SYNC_INTERVAL_MS : RETRY_AFTER_FAILURE_MS)
    ) {
      logger.debug('[portfolio-sync] engine skip: throttled', {
        agoMs: clock.now() - entry.lastAttemptAt,
        key,
      })

      return Promise.resolve()
    }

    entry.inFlight = true
    entry.isOutdated = false
    const startedAt = clock.now()

    logger.debug('[portfolio-sync] engine sync start', {
      forced: options?.force === true,
      key,
    })

    const sync = (async () => {
      try {
        entry.data = await target.scan()
        entry.error = null
        entry.syncedAt = clock.now()

        void store?.save(target.scope, { data: entry.data, syncedAt: entry.syncedAt })

        logger.debug('[portfolio-sync] engine sync ok', {
          key,
          ms: clock.now() - startedAt,
        })
      } catch (cause) {
        entry.error = cause instanceof Error ? cause.message : String(cause)

        logger.warn('[portfolio-sync] engine sync failed', {
          error: entry.error,
          key,
          ms: clock.now() - startedAt,
        })
      } finally {
        entry.inFlight = false
        entry.inFlightSync = null
        entry.lastAttemptAt = entry.isOutdated ? null : clock.now()
        target.onSettled?.()
      }
    })()

    entry.inFlightSync = sync

    return sync
  }

  const syncResolved = async (
    target: PortfolioSyncTarget,
    options?: { force?: boolean },
  ): Promise<PortfolioSnapshot> => {
    const entry = ensureEntry(portfolioKey(target.scope))

    await hydrate(target.scope, entry)

    await runSync(target, options)

    return snapshotOf(entry)
  }

  return {
    async getSnapshot(target) {
      const entry = ensureEntry(portfolioKey(target.scope))

      await hydrate(target.scope, entry)

      void runSync(target)

      return snapshotOf(entry)
    },
    outdate(scope) {
      const entry = cache.get(portfolioKey(scope))

      if (!entry) return

      entry.isOutdated = entry.inFlight
      entry.lastAttemptAt = null
    },
    refresh: target => syncResolved(target, { force: true }),
    syncTarget: target => syncResolved(target),
  }
}
