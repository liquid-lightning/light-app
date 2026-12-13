import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js'
import * as SecureStore from 'expo-secure-store'

const SIGNING_KEY_STORAGE_KEY = 'auth-signing-key'

/**
 * How the OS gates reads of the secret scalar.
 *
 * `biometric` adds a user-presence check on every read. It is only available
 * when the device has biometrics or a device credential enrolled, so the mode
 * is chosen once at key creation and recorded — reading with options that do
 * not match the ones used to write fails.
 */
export type SigningKeyProtection = 'biometric' | 'device-unlock'

export type SignRequest = {
  message: Uint8Array
  protection: SigningKeyProtection
  /** Shown by the OS prompt when `protection` is `biometric`. */
  authenticationPrompt?: string
}

export function isBiometricProtectionAvailable(): boolean {
  return SecureStore.canUseBiometricAuthentication()
}

function storageOptions(
  protection: SigningKeyProtection,
  authenticationPrompt?: string,
): SecureStore.SecureStoreOptions {
  return {
    // Never leaves this device and never lands in an iCloud/iTunes backup.
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    requireAuthentication: protection === 'biometric',
    ...(authenticationPrompt ? { authenticationPrompt } : {}),
  }
}

/**
 * Generates a secp256k1 key pair, writes the secret scalar to the OS keystore,
 * and returns only the public half.
 *
 * The secret is never returned to a caller and never reaches reactive state.
 */
export async function createSigningKey(
  protection: SigningKeyProtection,
): Promise<{ publicKey: string }> {
  const { secretKey, publicKey } = secp256k1.keygen()

  try {
    await SecureStore.setItemAsync(
      SIGNING_KEY_STORAGE_KEY,
      bytesToHex(secretKey),
      storageOptions(protection),
    )
  } finally {
    secretKey.fill(0)
  }

  return { publicKey: bytesToHex(publicKey) }
}

/**
 * Signs `message` with the stored key.
 *
 * The scalar exists in JS only for the duration of this call. Clearing the
 * byte array afterwards is best effort — the hex string it was decoded from
 * stays in the heap until the collector runs.
 *
 * Throws when no key is stored, and propagates the platform error when the
 * user fails or cancels the OS prompt. Neither case is a silent `null`.
 */
export async function signWithStoredKey({
  message,
  protection,
  authenticationPrompt,
}: SignRequest): Promise<string> {
  const stored = await SecureStore.getItemAsync(
    SIGNING_KEY_STORAGE_KEY,
    storageOptions(protection, authenticationPrompt),
  )

  if (stored === null) {
    throw new Error('No signing key is stored on this device')
  }

  const secretKey = hexToBytes(stored)

  try {
    return bytesToHex(secp256k1.sign(message, secretKey, { prehash: true }))
  } finally {
    secretKey.fill(0)
  }
}

export async function destroySigningKey(protection: SigningKeyProtection): Promise<void> {
  await SecureStore.deleteItemAsync(SIGNING_KEY_STORAGE_KEY, storageOptions(protection))
}

/** Pure: verifies a signature against a public key. Touches no stored secret. */
export function verifySignature(
  signature: string,
  message: Uint8Array,
  publicKey: string,
): boolean {
  return secp256k1.verify(hexToBytes(signature), message, hexToBytes(publicKey), { prehash: true })
}
