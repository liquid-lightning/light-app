import type * as WalletNativeModule from '@repo/wallet-native'

export type { Logger } from '@repo/logger'

/** Synchronous string key-value storage: MMKV in the app, a `Map` in tests. Not encrypted. */
export interface KeyValueStore {
  getString(key: string): string | undefined
  set(key: string, value: string): void
  remove(key: string): void
  getAllKeys(): string[]
}

/**
 * Hardware-backed secret storage: expo-secure-store in the app (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`,
 * no `requireAuthentication`; the app's local auth gates `unlock()`). Holds the vault data key.
 */
export interface SecureKeyStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** The WebCrypto subset the vault uses (AES-GCM data key and item encryption). */
export type VaultSubtle = Pick<
  SubtleCrypto,
  'generateKey' | 'importKey' | 'exportKey' | 'encrypt' | 'decrypt'
>

/** react-native-quick-crypto in the app, Bun's `globalThis.crypto` in tests. */
export interface CryptoPort {
  subtle: VaultSubtle
  getRandomValues<T extends Uint8Array<ArrayBuffer>>(array: T): T
  randomUUID(): string
}

export interface Clock {
  now(): number
}

/** Plain `fetch`; wallet-core applies its own timeouts (`shared/fetchWithTimeout`). */
export interface Http {
  fetch: typeof fetch
}

/**
 * The `@repo/wallet-native` module (LWK + Simplex UniFFI bindings). Type-only: its runtime entry
 * loads React Native, so the value is injected (the RN module in the app, the N-API host bindings
 * from `packages/wallet-native/test/generated` in tests).
 */
export type WalletNative = typeof WalletNativeModule

export type WalletEventName =
  | 'accountsChanged'
  | 'chainChanged'
  /** App-facing only: the connected dapps or their sessions changed. */
  | 'dappSessionsUpdated'
  /** App-facing only: an account's Lightning on a chain changed (`accountGroupId`, `chainId`). */
  | 'lightningChanged'
  /**
   * App-facing only: an account's holdings may read differently (`accountGroupId`): a source's
   * read landed, the selection or the account's Lightning changed.
   */
  | 'holdingsChanged'

export type WalletEventPayload = {
  /** On `lightningChanged` and `holdingsChanged`: the account concerned. */
  accountGroupId?: string
  chainId?: string
  /** On `accountsChanged`: set when the wallet locked or unlocked rather than an account changed. */
  cause?: 'lock' | 'unlock'
}

export type WalletEventListener = (payload: WalletEventPayload) => void

/** Wallet state-change notifications for the app and, later, connected dapps. */
export interface WalletEvents {
  emit(event: WalletEventName, payload?: WalletEventPayload): void
  /** Returns an unsubscribe function. */
  on(event: WalletEventName, listener: WalletEventListener): () => void
}
