import { describe, expect, test } from 'bun:test'

import { bytesToBase64 } from '../shared/base64'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../testing/memoryPorts'
import { rejectionOf } from '../testing/rejection'
import { createSecureVault } from './createSecureVault'
import type { SecureVaultErrorCode } from './errors'
import {
  SECURE_VAULT_DATA_KEY_STORAGE_KEY,
  SECURE_VAULT_META_STORAGE_KEY,
  SECURE_VAULT_STORAGE_PREFIX,
} from './records'
import { toItemStorageKey } from './storage'

function setup() {
  const kv = createMemoryKeyValueStore()
  const secureKeys = createMemorySecureKeyStore()
  const clock = createManualClock()
  const vault = createSecureVault({ clock, crypto: bunCryptoPort, kv, secureKeys })

  return { clock, kv, secureKeys, vault }
}

async function expectVaultError(promise: Promise<unknown>, code: SecureVaultErrorCode) {
  expect(await rejectionOf(promise)).toMatchObject({ code, name: 'SecureVaultError' })
}

describe('secure vault lifecycle', () => {
  test('an item written before locking reads back after unlocking', async () => {
    const { kv, secureKeys, vault } = setup()

    expect(vault.getStatus()).toEqual({ hasVault: false, isUnlocked: false })

    await vault.create()
    await vault.storage().setItem('key-manager:state', '{"secret":"words"}')

    expect(vault.lock()).toMatchObject({ hasVault: true, isUnlocked: false })
    expect(() => vault.storage()).toThrow('Wallet is locked')

    expect(await vault.unlock()).toMatchObject({ hasVault: true, isUnlocked: true })
    expect(await vault.storage().getItem('key-manager:state')).toBe('{"secret":"words"}')
    expect(await vault.storage().getItem('missing')).toBeNull()

    expect(secureKeys.entries.has(SECURE_VAULT_DATA_KEY_STORAGE_KEY)).toBe(true)
    expect(JSON.parse(kv.entries.get(SECURE_VAULT_META_STORAGE_KEY) ?? '')).toMatchObject({
      dataKey: { key: SECURE_VAULT_DATA_KEY_STORAGE_KEY, storage: 'secure-store' },
      version: 3,
    })
    expect([...kv.entries.values()].join()).not.toContain('words')
  })

  test('an unlocked storage handle stops working once the vault locks', async () => {
    const { vault } = setup()

    await vault.create()

    const storage = vault.storage()

    vault.lock()

    await expectVaultError(storage.getItem('anything'), 'locked')
    await expectVaultError(storage.setItem('anything', 'value'), 'locked')
  })

  test('creating over an existing vault is refused', async () => {
    const { vault } = setup()

    await vault.create()
    vault.lock()

    await expectVaultError(vault.create(), 'vault-exists')
  })

  test('the status carries the meta timestamps and moves with every write', async () => {
    const { clock, vault } = setup()

    const created = await vault.create()

    clock.advance(1_000)
    await vault.storage().setItem('item', 'value')

    expect(vault.getStatus()).toEqual({
      createdAt: created.createdAt,
      hasVault: true,
      isUnlocked: true,
      updatedAt: (created.createdAt ?? 0) + 1_000,
    })
  })
})

describe('unlock failures are told apart', () => {
  test('no vault', async () => {
    await expectVaultError(setup().vault.unlock(), 'vault-missing')
  })

  test('a damaged meta record', async () => {
    const { kv, vault } = setup()

    await vault.create()
    vault.lock()
    kv.set(SECURE_VAULT_META_STORAGE_KEY, '{"version":3}')

    expect(vault.getStatus()).toEqual({ hasVault: true, isUnlocked: false })
    await expectVaultError(vault.unlock(), 'meta-corrupt')
  })

  test('a data key missing from secure storage', async () => {
    const { secureKeys, vault } = setup()

    await vault.create()
    vault.lock()
    await secureKeys.remove(SECURE_VAULT_DATA_KEY_STORAGE_KEY)

    await expectVaultError(vault.unlock(), 'data-key-missing')
  })

  test('a different or malformed data key', async () => {
    const { secureKeys, vault } = setup()

    await vault.create()
    vault.lock()

    await secureKeys.set(SECURE_VAULT_DATA_KEY_STORAGE_KEY, bytesToBase64(new Uint8Array(32)))
    await expectVaultError(vault.unlock(), 'data-key-invalid')

    await secureKeys.set(SECURE_VAULT_DATA_KEY_STORAGE_KEY, 'not base64!')
    await expectVaultError(vault.unlock(), 'data-key-invalid')

    expect(vault.getStatus().isUnlocked).toBe(false)
  })
})

describe('tampered items fail to decrypt', () => {
  test('a modified ciphertext', async () => {
    const { kv, vault } = setup()

    await vault.create()
    await vault.storage().setItem('item', 'value')

    const storageKey = toItemStorageKey('item')
    const record = JSON.parse(kv.entries.get(storageKey) ?? '') as { ciphertext: string }
    const flipped = record.ciphertext.startsWith('A') ? 'B' : 'A'

    kv.set(
      storageKey,
      JSON.stringify({ ...record, ciphertext: flipped + record.ciphertext.slice(1) }),
    )

    await expectVaultError(vault.storage().getItem('item'), 'item-corrupt')
  })

  test('a record copied under another item key (AAD mismatch)', async () => {
    const { kv, vault } = setup()

    await vault.create()
    await vault.storage().setItem('chains:store', 'chains')
    await vault.storage().setItem('key-manager:state', 'secrets')

    kv.set(
      toItemStorageKey('chains:store'),
      kv.entries.get(toItemStorageKey('key-manager:state')) ?? '',
    )

    await expectVaultError(vault.storage().getItem('chains:store'), 'item-corrupt')
  })

  test('a malformed record', async () => {
    const { kv, vault } = setup()

    await vault.create()
    kv.set(toItemStorageKey('item'), 'garbage')

    await expectVaultError(vault.storage().getItem('item'), 'item-corrupt')
  })
})

test('reset leaves no vault keys and no data key, and keeps unrelated settings', async () => {
  const { kv, secureKeys, vault } = setup()

  kv.set('wallet-vault:auto-lock-minutes', '{"minutes":5,"version":1}')
  await vault.create()
  await vault.storage().setItem('a', '1')
  await vault.storage().setItem('b', '2')

  expect(await vault.reset()).toEqual({ hasVault: false, isUnlocked: false })
  expect(kv.getAllKeys().filter(key => key.startsWith(SECURE_VAULT_STORAGE_PREFIX))).toEqual([])
  expect(kv.getAllKeys()).toEqual(['wallet-vault:auto-lock-minutes'])
  expect(secureKeys.entries.size).toBe(0)

  await vault.create()
  expect(await vault.storage().getItem('a')).toBeNull()
})

test('concurrent updates of one item each see the previous write', async () => {
  const { vault } = setup()

  await vault.create()
  await vault.storage().setItem('counter', '0')

  const storage = vault.storage()

  await Promise.all(
    Array.from({ length: 10 }, () =>
      storage.updateItem('counter', value => String(Number(value) + 1)),
    ),
  )

  expect(await storage.getItem('counter')).toBe('10')
})
