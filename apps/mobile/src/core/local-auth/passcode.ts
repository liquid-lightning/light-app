import { bytesToHex, hexToBytes } from '@noble/curves/utils.js'
import * as SecureStore from 'expo-secure-store'
import { argon2, randomBytes } from 'react-native-quick-crypto'

const PASSCODE_STORAGE_KEY = 'local-auth-passcode'

// RFC 9106 §4, second recommended option: 64 MiB, t=3, p=1.
//
// A 4-digit passcode has 10_000 candidates, so no KDF makes it brute-force
// resistant offline — this raises the cost per guess and, more importantly,
// keeps the passcode itself out of application state entirely.
const ARGON2_MEMORY_KIB = 64 * 1024
const ARGON2_PASSES = 3
const ARGON2_PARALLELISM = 1
const ARGON2_TAG_LENGTH = 32
const SALT_BYTES = 16

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

type StoredPasscode = {
  hash: string
  salt: string
}

// The callback form is used rather than argon2Sync: 64 MiB of hashing blocks
// the JS thread, and this runs while the user is typing on the numpad.
function derive(passcode: string, salt: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: passcode,
        nonce: salt,
        parallelism: ARGON2_PARALLELISM,
        tagLength: ARGON2_TAG_LENGTH,
        memory: ARGON2_MEMORY_KIB,
        passes: ARGON2_PASSES,
      },
      (error, result) => {
        if (error) {
          reject(error)
          return
        }

        resolve(result)
      },
    )
  })
}

function equalsInConstantTime(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false

  let difference = 0
  for (let i = 0; i < a.length; i++) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0)
  }

  return difference === 0
}

async function readStoredPasscode(): Promise<StoredPasscode | null> {
  const raw = await SecureStore.getItemAsync(PASSCODE_STORAGE_KEY, SECURE_STORE_OPTIONS)

  if (raw === null) return null

  const parsed: unknown = JSON.parse(raw)

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    typeof (parsed as StoredPasscode).hash !== 'string' ||
    typeof (parsed as StoredPasscode).salt !== 'string'
  ) {
    throw new Error('Stored passcode is malformed')
  }

  return parsed as StoredPasscode
}

/** Derives and stores the passcode. The passcode itself is never persisted. */
export async function storePasscode(passcode: string): Promise<void> {
  const salt = randomBytes(SALT_BYTES)
  const hash = await derive(passcode, salt)

  const entry: StoredPasscode = { hash: bytesToHex(hash), salt: bytesToHex(salt) }

  await SecureStore.setItemAsync(PASSCODE_STORAGE_KEY, JSON.stringify(entry), SECURE_STORE_OPTIONS)
}

/**
 * Throws when no passcode is stored — that is a broken invariant, not a wrong
 * passcode, and must not be reported to the user as a failed attempt.
 */
export async function verifyPasscode(passcode: string): Promise<boolean> {
  const stored = await readStoredPasscode()

  if (stored === null) {
    throw new Error('No passcode is stored on this device')
  }

  const candidate = await derive(passcode, hexToBytes(stored.salt))

  return equalsInConstantTime(candidate, hexToBytes(stored.hash))
}

export async function hasStoredPasscode(): Promise<boolean> {
  return (await SecureStore.getItemAsync(PASSCODE_STORAGE_KEY, SECURE_STORE_OPTIONS)) !== null
}

export async function clearStoredPasscode(): Promise<void> {
  await SecureStore.deleteItemAsync(PASSCODE_STORAGE_KEY, SECURE_STORE_OPTIONS)
}
