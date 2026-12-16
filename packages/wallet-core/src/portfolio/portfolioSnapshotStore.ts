import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { PortfolioData, WalletScope } from '../wallet/types'

export type PersistedPortfolioSnapshot = {
  data: PortfolioData
  syncedAt: number
}

/** The key of one account's portfolio on one chain. */
export function portfolioKey({ accountGroupId, chainId }: WalletScope): string {
  return `${accountGroupId}::${chainId}`
}

/**
 * The last synced portfolio per `portfolioKey`. Asynchronous so an encrypted persistent store can
 * replace the in-memory one without changing callers.
 */
export type PortfolioSnapshotStore = {
  load: (key: string) => Promise<PersistedPortfolioSnapshot | null>
  removeForAccountGroup: (accountGroupId: AccountGroupId) => Promise<void>
  save: (key: string, snapshot: PersistedPortfolioSnapshot) => Promise<void>
}

/**
 * Session-lifetime snapshots (the extension kept them in `browser.storage.session`): held in this
 * instance's memory, so they are gone after process death.
 */
export function createMemoryPortfolioSnapshotStore(): PortfolioSnapshotStore {
  const snapshots = new Map<string, PersistedPortfolioSnapshot>()

  return {
    async load(key) {
      return snapshots.get(key) ?? null
    },
    async removeForAccountGroup(accountGroupId) {
      const prefix = portfolioKey({ accountGroupId, chainId: '' })

      for (const key of snapshots.keys()) {
        if (key.startsWith(prefix)) snapshots.delete(key)
      }
    },
    async save(key, snapshot) {
      snapshots.set(key, snapshot)
    },
  }
}
