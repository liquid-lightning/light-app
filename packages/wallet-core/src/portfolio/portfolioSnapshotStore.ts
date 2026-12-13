import type { PortfolioData } from '../accounts/types'

export type PersistedPortfolioSnapshot = {
  data: PortfolioData
  syncedAt: number
}

/**
 * The last synced portfolio per `<accountGroupId>::<chainId>` key. Asynchronous so an encrypted
 * persistent store can replace the in-memory one without changing callers.
 */
export type PortfolioSnapshotStore = {
  load: (key: string) => Promise<PersistedPortfolioSnapshot | null>
  removeForAccountGroup: (accountGroupId: string) => Promise<void>
  save: (key: string, snapshot: PersistedPortfolioSnapshot) => Promise<void>
}

/**
 * Session-lifetime snapshots (the extension kept them in `browser.storage.session`): held in this
 * instance's memory, so they are gone after process death. They hold UTXO blinding secrets.
 */
export function createMemoryPortfolioSnapshotStore(): PortfolioSnapshotStore {
  const snapshots = new Map<string, PersistedPortfolioSnapshot>()

  return {
    async load(key) {
      return snapshots.get(key) ?? null
    },
    async removeForAccountGroup(accountGroupId) {
      const prefix = `${accountGroupId}::`

      for (const key of snapshots.keys()) {
        if (key.startsWith(prefix)) snapshots.delete(key)
      }
    },
    async save(key, snapshot) {
      snapshots.set(key, snapshot)
    },
  }
}
