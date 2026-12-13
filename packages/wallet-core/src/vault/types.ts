/** Vault presence and lock state. `createdAt`/`updatedAt` come from the vault meta record. */
export type SecureVaultStatus = {
  createdAt?: number
  hasVault: boolean
  isUnlocked: boolean
  updatedAt?: number
}

/**
 * Encrypted item storage over an unlocked vault: each item is one AES-GCM record (fresh IV, AAD
 * `lightspear:vault:v3:item:<key>`) under `lightspear:vault:v3:item:<base64url(key)>` in the
 * `KeyValueStore`. `getItem` resolves `null` for a missing item. `updateItem` reads, applies
 * `update` and writes, serialized per key. Every method rejects once the vault is locked.
 */
export type SecureVaultStorage = {
  deleteItem: (key: string) => Promise<void>
  getItem: (key: string) => Promise<string | null>
  setItem: (key: string, value: string) => Promise<void>
  updateItem: (key: string, update: (value: string | null) => string) => Promise<string>
}

/**
 * The encrypted vault (secret model Q1): a random AES-GCM-256 data key kept base64 in the
 * `SecureKeyStore` under `lightspear:vault:v3:data-key`, the v3 meta record in the
 * `KeyValueStore` under `lightspear:vault:v3:meta`. Unlocked state (the imported data key) lives
 * only in this instance's memory: process death means locked.
 */
export type SecureVault = {
  getStatus: () => SecureVaultStatus
  /** Creates the data key and meta record and leaves the vault unlocked. Rejects if one exists. */
  create: () => Promise<SecureVaultStatus>
  /** Loads the data key from the `SecureKeyStore`. The app has already passed local auth. */
  unlock: () => Promise<SecureVaultStatus>
  /** Forgets the in-memory data key. */
  lock: () => SecureVaultStatus
  /** Deletes the data key, the meta record and every item. */
  reset: () => Promise<SecureVaultStatus>
  /** The unlocked item storage; throws while locked. */
  storage: () => SecureVaultStorage
}
