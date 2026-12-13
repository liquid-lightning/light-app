import { z } from 'zod'

import { SECURE_VAULT_CRYPTO } from './crypto'

export const SECURE_VAULT_VERSION = 3
/** Prefix of every `KeyValueStore` key the vault owns; reset removes all of them. */
export const SECURE_VAULT_STORAGE_PREFIX = 'lightspear:vault:v3:'
export const SECURE_VAULT_META_STORAGE_KEY = `${SECURE_VAULT_STORAGE_PREFIX}meta`
export const SECURE_VAULT_ITEM_STORAGE_PREFIX = `${SECURE_VAULT_STORAGE_PREFIX}item:`
export const SECURE_VAULT_ADDITIONAL_DATA = 'lightspear:vault:v3'
/** `SecureKeyStore` key of the base64 raw data key. */
export const SECURE_VAULT_DATA_KEY_STORAGE_KEY = `${SECURE_VAULT_STORAGE_PREFIX}data-key`

const sealedSchema = z.object({
  ciphertext: z.string().min(1),
  iv: z.string().min(1),
})

const secureVaultMetaRecordSchema = z.object({
  algorithm: z.literal(SECURE_VAULT_CRYPTO.algorithm),
  createdAt: z.number(),
  dataKey: z.object({
    key: z.string().min(1),
    storage: z.literal('secure-store'),
  }),
  /**
   * An empty string sealed under the data key (AAD `lightspear:vault:v3:key-check`): unlock
   * proves the stored key opens this vault without touching any item.
   */
  keyCheck: sealedSchema,
  updatedAt: z.number(),
  version: z.literal(SECURE_VAULT_VERSION),
})

const secureVaultItemRecordSchema = sealedSchema.extend({
  algorithm: z.literal(SECURE_VAULT_CRYPTO.algorithm),
  createdAt: z.number(),
  updatedAt: z.number(),
  version: z.literal(SECURE_VAULT_VERSION),
})

export type SecureVaultMetaRecord = z.infer<typeof secureVaultMetaRecordSchema>

export type SecureVaultItemRecord = z.infer<typeof secureVaultItemRecordSchema>

/** Parses a stored record; `null` when the JSON or its shape is invalid. */
export function parseSecureVaultMetaRecord(raw: string): SecureVaultMetaRecord | null {
  return parseRecord(raw, secureVaultMetaRecordSchema)
}

export function parseSecureVaultItemRecord(raw: string): SecureVaultItemRecord | null {
  return parseRecord(raw, secureVaultItemRecordSchema)
}

export function toKeyCheckAdditionalData(): string {
  return `${SECURE_VAULT_ADDITIONAL_DATA}:key-check`
}

export function toItemAdditionalData(key: string): string {
  return `${SECURE_VAULT_ADDITIONAL_DATA}:item:${key}`
}

function parseRecord<TRecord>(raw: string, schema: z.ZodType<TRecord>): TRecord | null {
  let value: unknown

  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }

  const result = schema.safeParse(value)

  return result.success ? result.data : null
}
