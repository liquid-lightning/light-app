export type ActiveScanTarget<T> = {
  key: string
  target: T
}

/** The portfolio scanned last, so it can be rescanned without resolving the account again. */
export type ScanTargetStore<T> = {
  clear: () => Promise<void>
  load: () => Promise<ActiveScanTarget<T> | null>
  save: (key: string, target: T) => Promise<void>
}

/**
 * Session-lifetime scan target (the extension kept it in `browser.storage.session`), held in this
 * instance's memory. A Liquid target's CT descriptor carries the SLIP-77 master blinding key.
 */
export function createMemoryScanTargetStore<T>(): ScanTargetStore<T> {
  let active: ActiveScanTarget<T> | null = null

  return {
    async clear() {
      active = null
    },
    async load() {
      return active
    },
    async save(key, target) {
      active = { key, target }
    },
  }
}
