import type { SecureVaultStorage } from '../types'

/**
 * One JSON value stored as one vault item. Reads run `JSON.parse`, then `parse`.
 * Every method takes an optional explicit storage (used while a session is being created);
 * otherwise it resolves `storage()` from its input, which throws while locked. `update` calls are
 * serialized per key, so concurrent updates never lose a write. `require` rejects when the item is
 * missing.
 */
export type SecureJsonStore<TValue> = {
  delete: (storage?: SecureVaultStorage) => Promise<void>
  get: (storage?: SecureVaultStorage) => Promise<TValue | null>
  require: (storage?: SecureVaultStorage) => Promise<TValue>
  set: (value: TValue, storage?: SecureVaultStorage) => Promise<TValue>
  update: (
    update: (value: TValue | null) => TValue,
    storage?: SecureVaultStorage,
  ) => Promise<TValue>
}

export type CreateSecureJsonStoreInput<TValue> = {
  key: string
  /** Validates the stored record (zod in practice); throws when invalid. */
  parse: (value: unknown) => TValue
  /** The default storage: the unlocked vault's item storage. */
  storage: () => SecureVaultStorage
}
