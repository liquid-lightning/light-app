import type { WalletEventListener, WalletEventName, WalletEvents } from '../ports'

/** An in-process `WalletEvents`: listeners run synchronously, in subscription order. */
export function createWalletEvents(): WalletEvents {
  const listeners = new Map<WalletEventName, Set<WalletEventListener>>()

  return {
    emit(event, payload = {}) {
      for (const listener of listeners.get(event) ?? []) listener(payload)
    },
    on(event, listener) {
      const forEvent = listeners.get(event) ?? new Set()

      forEvent.add(listener)
      listeners.set(event, forEvent)

      return () => {
        forEvent.delete(listener)
      }
    },
  }
}
