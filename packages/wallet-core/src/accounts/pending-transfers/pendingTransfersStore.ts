import type { AssetId } from '../../wallet/types'

/** A sent transfer not yet in the scanned activity: `amount` in the base units of `assetId`. */
export type PendingTransfer = {
  amount: string
  assetId: AssetId
  createdAt: number
  txid: string
}

export type PendingTransfersStore = {
  add: (storageKey: string, entry: PendingTransfer) => Promise<void>
  load: (storageKey: string) => Promise<PendingTransfer[]>
  remove: (storageKey: string, txid: string) => Promise<void>
  /** Listener runs with the key whose entries changed. Returns an unsubscribe function. */
  subscribe: (listener: (storageKey: string) => void) => () => void
}

const STORAGE_PREFIX = 'pending-transfers:'

export function pendingTransfersStorageKey(accountGroupId: string, chainId: string): string {
  return `${STORAGE_PREFIX}${accountGroupId}::${chainId}`
}

/**
 * Session-lifetime pending transfers (the extension kept them in `browser.storage.session`): held in
 * this instance's memory, so they are gone after process death.
 */
export function createSessionPendingTransfersStore(): PendingTransfersStore {
  const entriesByKey = new Map<string, PendingTransfer[]>()
  const listeners = new Set<(storageKey: string) => void>()

  const write = (storageKey: string, entries: PendingTransfer[]): void => {
    if (entries.length === 0) entriesByKey.delete(storageKey)
    else entriesByKey.set(storageKey, entries)

    for (const listener of listeners) listener(storageKey)
  }

  return {
    async add(storageKey, entry) {
      const entries = entriesByKey.get(storageKey) ?? []

      if (entries.some(candidate => candidate.txid === entry.txid)) return

      write(storageKey, [{ ...entry }, ...entries])
    },
    async load(storageKey) {
      return (entriesByKey.get(storageKey) ?? []).map(entry => ({ ...entry }))
    },
    async remove(storageKey, txid) {
      const entries = entriesByKey.get(storageKey) ?? []
      const next = entries.filter(candidate => candidate.txid !== txid)

      if (next.length === entries.length) return

      write(storageKey, next)
    },
    subscribe(listener) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
  }
}
