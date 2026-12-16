// Installs the native WebCrypto the vault uses before the core captures it.
import '@/core/crypto/install'
import { createWalletCore, type SecureKeyStore } from '@repo/wallet-core'
import * as walletNative from '@repo/wallet-native'
import * as SecureStore from 'expo-secure-store'
import { createMMKV } from 'react-native-mmkv'

import { logger } from '@/core/logging'

import { lightningSetup } from './lightning-endpoints'

// Only on this device and only while it is unlocked: the data key never
// reaches a backup, so a restored device holds the encrypted vault without the
// key that opens it, and the wallet comes back from the recovery phrase.
const SECURE_KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

// SecureStore keys allow only letters, digits, ".", "-" and "_", while the
// core's keys are namespaced with ":". Every other character, "_" included,
// becomes "_<hex code>_", which keeps distinct keys distinct.
function toSecureStoreKey(key: string) {
  return key.replace(/[^A-Za-z0-9.-]/g, char => `_${char.charCodeAt(0).toString(16)}_`)
}

const secureKeys: SecureKeyStore = {
  get: key => SecureStore.getItemAsync(toSecureStoreKey(key), SECURE_KEY_OPTIONS),
  set: (key, value) => SecureStore.setItemAsync(toSecureStoreKey(key), value, SECURE_KEY_OPTIONS),
  remove: key => SecureStore.deleteItemAsync(toSecureStoreKey(key), SECURE_KEY_OPTIONS),
}

/**
 * The wallet core of this process: vault, session, accounts, chains and
 * Liquid. It starts locked; the app unlocks it after local auth.
 */
export const walletCore = createWalletCore({
  clock: Date,
  crypto: globalThis.crypto,
  http: { fetch: globalThis.fetch.bind(globalThis) },
  // Its own MMKV instance: the encrypted vault records and the wallet's plain
  // settings stay apart from the app's other storage.
  kv: createMMKV({ id: 'wallet-core' }),
  lightning: lightningSetup,
  logger: logger.child({ module: 'wallet-core' }),
  native: walletNative,
  secureKeys,
})
