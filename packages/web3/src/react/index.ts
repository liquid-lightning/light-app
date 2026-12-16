import { useSyncExternalStore } from 'react'

import type { ReadableStore } from '../store'

/** Current snapshot of a wallet session or transaction flow. */
export function useSnapshot<T>(store: ReadableStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
