import type { Clock, CryptoPort, KeyValueStore, SecureKeyStore } from '../ports'

/** A `Map`-backed `KeyValueStore` exposing its map for assertions. Tests only. */
export function createMemoryKeyValueStore(): KeyValueStore & { entries: Map<string, string> } {
  const entries = new Map<string, string>()

  return {
    entries,
    getAllKeys: () => [...entries.keys()],
    getString: key => entries.get(key),
    remove: key => {
      entries.delete(key)
    },
    set: (key, value) => {
      entries.set(key, value)
    },
  }
}

/** A `Map`-backed `SecureKeyStore` exposing its map for assertions. Tests only. */
export function createMemorySecureKeyStore(): SecureKeyStore & { entries: Map<string, string> } {
  const entries = new Map<string, string>()

  return {
    entries,
    get: async key => entries.get(key) ?? null,
    remove: async key => {
      entries.delete(key)
    },
    set: async (key, value) => {
      entries.set(key, value)
    },
  }
}

/** A clock the test moves by hand. Tests only. */
export function createManualClock(start = 1_700_000_000_000): Clock & {
  advance: (ms: number) => void
} {
  let now = start

  return {
    advance: ms => {
      now += ms
    },
    now: () => now,
  }
}

/** Bun's WebCrypto as the `CryptoPort`. Tests only. */
export const bunCryptoPort: CryptoPort = globalThis.crypto
