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

/** The last synced portfolio per scope. */
export type PortfolioSnapshotStore = {
  load: (scope: WalletScope) => Promise<PersistedPortfolioSnapshot | null>
  removeForAccountGroup: (accountGroupId: AccountGroupId) => Promise<void>
  save: (scope: WalletScope, snapshot: PersistedPortfolioSnapshot) => Promise<void>
}

/**
 * Session-lifetime snapshots (the extension kept them in `browser.storage.session`): held in this
 * instance's memory, so they are gone after process death.
 */
export function createMemoryPortfolioSnapshotStore(): PortfolioSnapshotStore {
  const snapshots = new Map<string, PersistedPortfolioSnapshot>()

  return {
    async load(scope) {
      return snapshots.get(portfolioKey(scope)) ?? null
    },
    async removeForAccountGroup(accountGroupId) {
      const prefix = portfolioKey({ accountGroupId, chainId: '' })

      for (const key of snapshots.keys()) {
        if (key.startsWith(prefix)) snapshots.delete(key)
      }
    },
    async save(scope, snapshot) {
      snapshots.set(portfolioKey(scope), snapshot)
    },
  }
}

/** Saves to and removes from every store; loads from the first that has the snapshot. */
export function combinePortfolioSnapshotStores(
  stores: readonly PortfolioSnapshotStore[],
): PortfolioSnapshotStore {
  return {
    async load(scope) {
      for (const store of stores) {
        const snapshot = await store.load(scope)

        if (snapshot) return snapshot
      }

      return null
    },
    async removeForAccountGroup(accountGroupId) {
      await Promise.all(stores.map(store => store.removeForAccountGroup(accountGroupId)))
    },
    async save(scope, snapshot) {
      await Promise.all(stores.map(store => store.save(scope, snapshot)))
    },
  }
}
