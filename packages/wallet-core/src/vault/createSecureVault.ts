import type { Clock, CryptoPort, KeyValueStore, SecureKeyStore } from '../ports'
import { base64ToBytes, bytesToBase64 } from '../shared/base64'
import {
  decryptVaultString,
  encryptVaultString,
  generateVaultDataKeyBytes,
  importVaultDataKey,
  randomBytes,
  SECURE_VAULT_CRYPTO,
} from './crypto'
import { SecureVaultError } from './errors'
import {
  parseSecureVaultMetaRecord,
  SECURE_VAULT_DATA_KEY_STORAGE_KEY,
  SECURE_VAULT_VERSION,
  toKeyCheckAdditionalData,
  type SecureVaultMetaRecord,
} from './records'
import {
  createKeyValueSecureVaultStorage,
  readSecureVaultMetaRecordRaw,
  removeSecureVaultRecords,
  writeSecureVaultMetaRecord,
} from './storage'
import type { SecureVault, SecureVaultStatus, SecureVaultStorage } from './types'

export type CreateSecureVaultDependencies = {
  clock: Clock
  crypto: CryptoPort
  kv: KeyValueStore
  secureKeys: SecureKeyStore
}

type UnlockedVault = {
  meta: SecureVaultMetaRecord
  storage: SecureVaultStorage
}

/**
 * The encrypted vault (secret model Q1). `create`, `unlock` and `reset` run one at a time; `lock`
 * is synchronous and wins over an `unlock` still in flight.
 */
export function createSecureVault(dependencies: CreateSecureVaultDependencies): SecureVault {
  const { clock, crypto, kv, secureKeys } = dependencies
  let unlocked: UnlockedVault | null = null
  // Bumped by every lock and reset, so an in-flight unlock never reopens a vault locked meanwhile.
  let lockGeneration = 0
  let transitions: Promise<unknown> = Promise.resolve()

  return {
    create: () => serialize(create),
    getStatus,
    lock,
    reset: () => serialize(reset),
    storage: () => {
      if (!unlocked) throw lockedError()

      return unlocked.storage
    },
    unlock: () => serialize(unlock),
  }

  function getStatus(): SecureVaultStatus {
    if (unlocked) return toStatus(unlocked.meta, true)

    const raw = readSecureVaultMetaRecordRaw(kv)

    if (raw === undefined) return { hasVault: false, isUnlocked: false }

    const meta = parseSecureVaultMetaRecord(raw)

    return meta ? toStatus(meta, false) : { hasVault: true, isUnlocked: false }
  }

  async function create(): Promise<SecureVaultStatus> {
    if (readSecureVaultMetaRecordRaw(kv) !== undefined) {
      throw new SecureVaultError(
        'vault-exists',
        'A wallet already exists. Reset it before creating a new one.',
      )
    }

    const rawDataKey = generateVaultDataKeyBytes(crypto)
    const dataKey = await importVaultDataKey(crypto.subtle, rawDataKey)
    const keyCheckIv = randomBytes(crypto, SECURE_VAULT_CRYPTO.ivBytes)
    const keyCheck = await encryptVaultString({
      additionalData: toKeyCheckAdditionalData(),
      dataKey,
      iv: keyCheckIv,
      subtle: crypto.subtle,
      value: '',
    })
    const now = clock.now()
    const meta: SecureVaultMetaRecord = {
      algorithm: SECURE_VAULT_CRYPTO.algorithm,
      createdAt: now,
      dataKey: { key: SECURE_VAULT_DATA_KEY_STORAGE_KEY, storage: 'secure-store' },
      keyCheck: { ciphertext: bytesToBase64(keyCheck), iv: bytesToBase64(keyCheckIv) },
      updatedAt: now,
      version: SECURE_VAULT_VERSION,
    }

    await secureKeys.set(meta.dataKey.key, bytesToBase64(rawDataKey))
    rawDataKey.fill(0)
    writeSecureVaultMetaRecord(kv, meta)
    open(meta, dataKey)

    return getStatus()
  }

  async function unlock(): Promise<SecureVaultStatus> {
    if (unlocked) return getStatus()

    const generation = lockGeneration
    const raw = readSecureVaultMetaRecordRaw(kv)

    if (raw === undefined) {
      throw new SecureVaultError('vault-missing', 'No wallet exists on this device.')
    }

    const meta = parseSecureVaultMetaRecord(raw)

    if (!meta) {
      throw new SecureVaultError('meta-corrupt', 'The wallet record is damaged. Reset the wallet.')
    }

    const storedDataKey = await secureKeys.get(meta.dataKey.key)

    if (storedDataKey === null) {
      throw new SecureVaultError(
        'data-key-missing',
        'The wallet key is missing from secure storage. Reset the wallet and restore it.',
      )
    }

    const dataKey = await loadDataKey(storedDataKey, meta)

    if (generation !== lockGeneration) throw lockedError()

    open(meta, dataKey)

    return getStatus()
  }

  function lock(): SecureVaultStatus {
    unlocked = null
    lockGeneration += 1

    return getStatus()
  }

  async function reset(): Promise<SecureVaultStatus> {
    lock()
    removeSecureVaultRecords(kv)
    await secureKeys.remove(SECURE_VAULT_DATA_KEY_STORAGE_KEY)

    return getStatus()
  }

  async function loadDataKey(stored: string, meta: SecureVaultMetaRecord): Promise<CryptoKey> {
    try {
      const rawDataKey = base64ToBytes(stored)

      if (rawDataKey.length !== SECURE_VAULT_CRYPTO.keyBytes) {
        throw new Error(`Expected a ${SECURE_VAULT_CRYPTO.keyBytes}-byte key`)
      }

      const dataKey = await importVaultDataKey(crypto.subtle, rawDataKey)

      rawDataKey.fill(0)
      await decryptVaultString({
        additionalData: toKeyCheckAdditionalData(),
        ciphertext: base64ToBytes(meta.keyCheck.ciphertext),
        dataKey,
        iv: base64ToBytes(meta.keyCheck.iv),
        subtle: crypto.subtle,
      })

      return dataKey
    } catch (error) {
      throw new SecureVaultError(
        'data-key-invalid',
        'The wallet key in secure storage does not open this wallet. Reset the wallet and restore it.',
        { cause: error },
      )
    }
  }

  function open(meta: SecureVaultMetaRecord, dataKey: CryptoKey): void {
    const session: UnlockedVault = {
      meta,
      storage: createKeyValueSecureVaultStorage({
        assertUnlocked: () => {
          if (unlocked !== session) throw lockedError()
        },
        clock,
        crypto,
        dataKey,
        kv,
        onItemsChanged: updatedAt => {
          session.meta = { ...session.meta, updatedAt }
          writeSecureVaultMetaRecord(kv, session.meta)
        },
      }),
    }

    unlocked = session
  }

  function serialize<TResult>(task: () => Promise<TResult>): Promise<TResult> {
    const run = transitions.then(task)

    transitions = run.catch(() => undefined)

    return run
  }
}

function toStatus(meta: SecureVaultMetaRecord, isUnlocked: boolean): SecureVaultStatus {
  return {
    createdAt: meta.createdAt,
    hasVault: true,
    isUnlocked,
    updatedAt: meta.updatedAt,
  }
}

function lockedError(): SecureVaultError {
  return new SecureVaultError('locked', 'Wallet is locked')
}
