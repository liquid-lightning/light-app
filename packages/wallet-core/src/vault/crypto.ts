import type { CryptoPort, VaultSubtle } from '../ports'
import { bytesToBase64 } from '../shared/base64'
import { bytesToUtf8, toArrayBufferBytes, utf8ToBytes } from '../shared/bytes'

export const SECURE_VAULT_CRYPTO = {
  algorithm: 'AES-GCM',
  ivBytes: 12,
  keyBytes: 32,
} as const

/** A fresh random AES-GCM-256 data key, raw. */
export function generateVaultDataKeyBytes(crypto: CryptoPort): Uint8Array {
  return randomBytes(crypto, SECURE_VAULT_CRYPTO.keyBytes)
}

/** Imports a raw data key as a non-extractable AES-GCM key. */
export function importVaultDataKey(
  subtle: VaultSubtle,
  rawDataKey: Uint8Array,
): Promise<CryptoKey> {
  return subtle.importKey(
    'raw',
    toArrayBufferBytes(rawDataKey),
    { name: SECURE_VAULT_CRYPTO.algorithm },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptVaultString(input: {
  additionalData: string
  dataKey: CryptoKey
  iv: Uint8Array
  subtle: VaultSubtle
  value: string
}): Promise<Uint8Array> {
  const ciphertext = await input.subtle.encrypt(
    {
      additionalData: toArrayBufferBytes(utf8ToBytes(input.additionalData)),
      iv: toArrayBufferBytes(input.iv),
      name: SECURE_VAULT_CRYPTO.algorithm,
    },
    input.dataKey,
    toArrayBufferBytes(utf8ToBytes(input.value)),
  )

  return new Uint8Array(ciphertext)
}

/** Rejects when the ciphertext, IV, AAD or key do not match (AES-GCM authentication). */
export async function decryptVaultString(input: {
  additionalData: string
  ciphertext: Uint8Array
  dataKey: CryptoKey
  iv: Uint8Array
  subtle: VaultSubtle
}): Promise<string> {
  const plaintext = await input.subtle.decrypt(
    {
      additionalData: toArrayBufferBytes(utf8ToBytes(input.additionalData)),
      iv: toArrayBufferBytes(input.iv),
      name: SECURE_VAULT_CRYPTO.algorithm,
    },
    input.dataKey,
    toArrayBufferBytes(input.ciphertext),
  )

  return bytesToUtf8(new Uint8Array(plaintext))
}

export function randomBytes(crypto: CryptoPort, length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length))
}

export function stringToBase64Url(value: string): string {
  return bytesToBase64(utf8ToBytes(value))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/u, '')
}
