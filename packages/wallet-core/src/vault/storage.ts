import type { Clock, CryptoPort, KeyValueStore } from '../ports'
import { base64ToBytes, bytesToBase64 } from '../shared/base64'
import {
  decryptVaultString,
  encryptVaultString,
  randomBytes,
  SECURE_VAULT_CRYPTO,
  stringToBase64Url,
} from './crypto'
import { SecureVaultError } from './errors'
import {
  parseSecureVaultItemRecord,
  SECURE_VAULT_ITEM_STORAGE_PREFIX,
  SECURE_VAULT_META_STORAGE_KEY,
  SECURE_VAULT_STORAGE_PREFIX,
  SECURE_VAULT_VERSION,
  toItemAdditionalData,
  type SecureVaultItemRecord,
  type SecureVaultMetaRecord,
} from './records'
import type { SecureVaultStorage } from './types'

export function readSecureVaultMetaRecordRaw(kv: KeyValueStore): string | undefined {
  return kv.getString(SECURE_VAULT_META_STORAGE_KEY)
}

export function writeSecureVaultMetaRecord(kv: KeyValueStore, record: SecureVaultMetaRecord): void {
  kv.set(SECURE_VAULT_META_STORAGE_KEY, JSON.stringify(record))
}

/** Removes the meta record, every item and anything else under the vault prefix. */
export function removeSecureVaultRecords(kv: KeyValueStore): void {
  for (const key of kv.getAllKeys()) {
    if (key.startsWith(SECURE_VAULT_STORAGE_PREFIX)) kv.remove(key)
  }
}

/**
 * Item storage for one unlocked period. `assertUnlocked` throws once that period ended (lock or
 * reset), and is checked again after every await so a write never lands in a locked or reset
 * vault. Writes to one key run one at a time.
 */
export function createKeyValueSecureVaultStorage(input: {
  assertUnlocked: () => void
  clock: Clock
  crypto: CryptoPort
  dataKey: CryptoKey
  kv: KeyValueStore
  onItemsChanged: (updatedAt: number) => void
}): SecureVaultStorage {
  const { assertUnlocked, clock, crypto, dataKey, kv } = input
  const queues = new Map<string, Promise<unknown>>()

  return {
    deleteItem: key =>
      enqueue(key, async () => {
        assertUnlocked()
        kv.remove(toItemStorageKey(key))
        input.onItemsChanged(clock.now())
      }),
    getItem: async key => {
      assertUnlocked()

      return readItem(key)
    },
    setItem: (key, value) => enqueue(key, () => writeItem(key, value)),
    updateItem: (key, update) =>
      enqueue(key, async () => {
        assertUnlocked()

        const nextValue = update(await readItem(key))

        await writeItem(key, nextValue)

        return nextValue
      }),
  }

  function enqueue<TResult>(key: string, task: () => Promise<TResult>): Promise<TResult> {
    const run = (queues.get(key) ?? Promise.resolve()).then(task)
    const tail = run.then(noop, noop)

    queues.set(key, tail)
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key)
    })

    return run
  }

  async function readItem(key: string): Promise<string | null> {
    const raw = kv.getString(toItemStorageKey(key))

    if (raw === undefined) return null

    const record = requireItemRecord(key, raw)
    let value: string

    try {
      value = await decryptVaultString({
        additionalData: toItemAdditionalData(key),
        ciphertext: base64ToBytes(record.ciphertext),
        dataKey,
        iv: base64ToBytes(record.iv),
        subtle: crypto.subtle,
      })
    } catch (error) {
      throw new SecureVaultError('item-corrupt', `Wallet item failed to decrypt: ${key}`, {
        cause: error,
      })
    }

    assertUnlocked()

    return value
  }

  async function writeItem(key: string, value: string): Promise<void> {
    assertUnlocked()

    const iv = randomBytes(crypto, SECURE_VAULT_CRYPTO.ivBytes)
    const ciphertext = await encryptVaultString({
      additionalData: toItemAdditionalData(key),
      dataKey,
      iv,
      subtle: crypto.subtle,
      value,
    })

    assertUnlocked()

    const storageKey = toItemStorageKey(key)
    const existingRaw = kv.getString(storageKey)
    const now = clock.now()
    const record: SecureVaultItemRecord = {
      algorithm: SECURE_VAULT_CRYPTO.algorithm,
      ciphertext: bytesToBase64(ciphertext),
      createdAt:
        (existingRaw === undefined ? null : parseSecureVaultItemRecord(existingRaw))?.createdAt ??
        now,
      iv: bytesToBase64(iv),
      updatedAt: now,
      version: SECURE_VAULT_VERSION,
    }

    kv.set(storageKey, JSON.stringify(record))
    input.onItemsChanged(now)
  }
}

function requireItemRecord(key: string, raw: string): SecureVaultItemRecord {
  const record = parseSecureVaultItemRecord(raw)

  if (!record) {
    throw new SecureVaultError('item-corrupt', `Wallet item record is malformed: ${key}`)
  }

  return record
}

export function toItemStorageKey(key: string): string {
  return `${SECURE_VAULT_ITEM_STORAGE_PREFIX}${stringToBase64Url(key)}`
}

function noop(): void {}
