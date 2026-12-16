import { isEqual } from 'es-toolkit'

/** Subscribable snapshot source; the shape `useSyncExternalStore` consumes. */
export type ReadableStore<T> = {
  getSnapshot: () => T
  subscribe: (listener: () => void) => () => void
}

export type WritableStore<T> = ReadableStore<T> & {
  set: (next: T) => void
}

/**
 * Keeps one immutable snapshot and notifies listeners only when a new value is
 * structurally different, so snapshots stay referentially stable for React.
 */
export function createStore<T>(initial: T): WritableStore<T> {
  let snapshot = initial
  const listeners = new Set<() => void>()

  return {
    getSnapshot: () => snapshot,
    subscribe: listener => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set: next => {
      if (isEqual(snapshot, next)) return
      snapshot = next
      for (const listener of listeners) listener()
    },
  }
}
