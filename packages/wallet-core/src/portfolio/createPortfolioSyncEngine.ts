import type { Clock, Logger } from '../ports'
import type { PortfolioData, PortfolioSnapshot } from '../wallet/types'
import type { PortfolioSnapshotStore } from './portfolioSnapshotStore'

export type PortfolioSyncTarget = {
  key: string
  scan: () => Promise<PortfolioData>
}

export type PortfolioSyncEngine = {
  /** The cached snapshot of `target`; starts a sync in the background when it is stale. */
  getSnapshot: (target: PortfolioSyncTarget) => Promise<PortfolioSnapshot>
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
      lastAttemptAt: null,
      syncedAt: null,
    }
    cache.set(key, entry)

    return entry
  }

  const hydrate = async (key: string, entry: CacheEntry): Promise<void> => {
    if (entry.hydrated || !store) return

    entry.hydrated = true

    if (entry.data !== null) return

    const persisted = await store.load(key)

    if (persisted && entry.data === null) {
      entry.data = persisted.data
      entry.syncedAt = persisted.syncedAt
    }
  }

  const runSync = (target: PortfolioSyncTarget, options?: { force?: boolean }): Promise<void> => {
    const entry = ensureEntry(target.key)

    if (entry.inFlightSync) return entry.inFlightSync

    if (
      !options?.force &&
      entry.lastAttemptAt !== null &&
      clock.now() - entry.lastAttemptAt <
        (entry.error === null ? MIN_SYNC_INTERVAL_MS : RETRY_AFTER_FAILURE_MS)
    ) {
      logger.debug('[portfolio-sync] engine skip: throttled', {
        agoMs: clock.now() - entry.lastAttemptAt,
        key: target.key,
      })

      return Promise.resolve()
    }

    entry.inFlight = true
    const startedAt = clock.now()

    logger.debug('[portfolio-sync] engine sync start', {
      forced: options?.force === true,
      key: target.key,
    })

    const sync = (async () => {
      try {
        entry.data = await target.scan()
        entry.error = null
        entry.syncedAt = clock.now()

        void store?.save(target.key, { data: entry.data, syncedAt: entry.syncedAt })

        logger.debug('[portfolio-sync] engine sync ok', {
          key: target.key,
          ms: clock.now() - startedAt,
        })
      } catch (cause) {
        entry.error = cause instanceof Error ? cause.message : String(cause)

        logger.warn('[portfolio-sync] engine sync failed', {
          error: entry.error,
          key: target.key,
          ms: clock.now() - startedAt,
        })
      } finally {
        entry.inFlight = false
        entry.inFlightSync = null
        entry.lastAttemptAt = clock.now()
      }
    })()

    entry.inFlightSync = sync

    return sync
  }

  const syncResolved = async (
    target: PortfolioSyncTarget,
    options?: { force?: boolean },
  ): Promise<PortfolioSnapshot> => {
    const entry = ensureEntry(target.key)

    await hydrate(target.key, entry)

    await runSync(target, options)

    return snapshotOf(entry)
  }

  return {
    async getSnapshot(target) {
      const entry = ensureEntry(target.key)

      await hydrate(target.key, entry)

      void runSync(target)

      return snapshotOf(entry)
    },
    refresh: target => syncResolved(target, { force: true }),
    syncTarget: target => syncResolved(target),
  }
}
