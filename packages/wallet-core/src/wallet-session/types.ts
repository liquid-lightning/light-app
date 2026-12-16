import type { Clock, KeyValueStore } from '../ports'
import type { SecureVault, SecureVaultStatus, SecureVaultStorage } from '../vault/types'

export type WalletSessionStatus = SecureVaultStatus

export type WalletSessionCreateInput = {
  seedMaterial: string
  /**
   * Identifies one creation request (non-empty). Repeating it never creates a second wallet: it
   * joins the request in flight, or resolves with the current status once that request
   * succeeded. A failed request is forgotten, so its key may try again.
   */
  idempotencyKey: string
}

/** Auto-lock delay in minutes: one of 5, 15, 30, 60, or 0 for never; default 15. */
export type AutoLockMinutes = 0 | 5 | 15 | 30 | 60

/**
 * Work the composition root runs inside session transitions (key-manager and chain-store
 * loading). A rejected `onCreate` resets the vault; a rejected `onUnlock` locks it again; both
 * rethrow. `onLock` clears every unlocked in-memory cache and must not throw.
 */
export type WalletSessionHooks = {
  onCreate: (storage: SecureVaultStorage, input: WalletSessionCreateInput) => Promise<void>
  onUnlock: (storage: SecureVaultStorage) => Promise<void>
  onLock: () => void
}

export type CreateWalletSessionDependencies = {
  clock: Clock
  hooks: WalletSessionHooks
  /** Holds the auto-lock setting (`wallet-vault:auto-lock-minutes`). */
  kv: KeyValueStore
  vault: SecureVault
}

/**
 * The wallet's lock lifecycle (was the extension's `walletVaultBackground`). No passphrase: the
 * app gates `unlock()` behind local auth. State is per instance; a new process starts locked.
 */
export type WalletSession = {
  getStatus: () => WalletSessionStatus
  /**
   * Creates the vault for `seedMaterial` (non-empty) and leaves it unlocked; emits onUnlocked.
   * Idempotent per `idempotencyKey` until the next reset.
   */
  create: (input: WalletSessionCreateInput) => Promise<WalletSessionStatus>
  unlock: () => Promise<WalletSessionStatus>
  lock: () => WalletSessionStatus
  /** Deletes the vault and everything in it; the session ends locked without a vault. */
  reset: () => Promise<WalletSessionStatus>
  /** The unlocked vault item storage; throws while locked. */
  storage: () => SecureVaultStorage
  /** Listener runs after every successful create or unlock. Returns an unsubscribe function. */
  onUnlocked: (listener: () => void) => () => void
  /** Listener runs after every lock and reset. Returns an unsubscribe function. */
  onLocked: (listener: () => void) => () => void
  getAutoLockMinutes: () => AutoLockMinutes
  /** Persists `minutes`, falling back to the default for a value outside the options. */
  setAutoLockMinutes: (minutes: number) => AutoLockMinutes
  /** Records user activity at `clock.now()`. */
  touchActivity: () => void
  /** Locks when unlocked and idle longer than the auto-lock delay; resolves whether it locked. */
  enforceAutoLock: () => Promise<boolean>
}
