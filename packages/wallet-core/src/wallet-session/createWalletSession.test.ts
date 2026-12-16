import { describe, expect, test } from 'bun:test'

import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../testing/memoryPorts'
import { rejectionOf } from '../testing/rejection'
import { createSecureVault } from '../vault/createSecureVault'
import { SECURE_VAULT_STORAGE_PREFIX } from '../vault/records'
import { createWalletSession } from './createWalletSession'
import type { WalletSessionHooks } from './types'

const SEED =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const KEY = 'create-1'

function setup(hooks: Partial<WalletSessionHooks> = {}) {
  const kv = createMemoryKeyValueStore()
  const secureKeys = createMemorySecureKeyStore()
  const clock = createManualClock()
  const vault = createSecureVault({ clock, crypto: bunCryptoPort, kv, secureKeys })
  const events: string[] = []
  const session = createWalletSession({
    clock,
    hooks: {
      onCreate: async (storage, input) => storage.setItem('key-manager:state', input.seedMaterial),
      onLock: () => events.push('cleared'),
      onUnlock: async storage => {
        events.push(`loaded ${await storage.getItem('key-manager:state')}`)
      },
      ...hooks,
    },
    kv,
    vault,
  })

  session.onUnlocked(() => events.push('unlocked'))
  session.onLocked(() => events.push('locked'))

  return { clock, events, kv, secureKeys, session }
}

describe('wallet session lifecycle', () => {
  test('create, lock and unlock round-trip the hook-written state', async () => {
    const { events, session } = setup()

    expect(await session.create({ seedMaterial: SEED, idempotencyKey: KEY })).toMatchObject({
      hasVault: true,
      isUnlocked: true,
    })
    expect(session.lock()).toMatchObject({ hasVault: true, isUnlocked: false })
    expect(await session.unlock()).toMatchObject({ isUnlocked: true })
    expect(await session.storage().getItem('key-manager:state')).toBe(SEED)

    expect(events).toEqual(['unlocked', 'cleared', 'locked', `loaded ${SEED}`, 'unlocked'])
  })

  test('a failing create hook leaves no vault behind', async () => {
    const { kv, secureKeys, session } = setup({
      onCreate: async storage => {
        await storage.setItem('key-manager:state', 'partial')
        throw new Error('chain store failed')
      },
    })

    expect(
      await rejectionOf(session.create({ seedMaterial: SEED, idempotencyKey: KEY })),
    ).toMatchObject({
      message: 'chain store failed',
    })

    expect(session.getStatus()).toEqual({ hasVault: false, isUnlocked: false })
    expect(kv.getAllKeys().some(key => key.startsWith(SECURE_VAULT_STORAGE_PREFIX))).toBe(false)
    expect(secureKeys.entries.size).toBe(0)
  })

  test('a failing unlock hook locks again without announcing an unlock', async () => {
    let failLoad = false
    const { events, session } = setup({
      onUnlock: async () => {
        if (failLoad) throw new Error('state invalid')
      },
    })

    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })
    session.lock()
    events.length = 0
    failLoad = true

    expect(await rejectionOf(session.unlock())).toMatchObject({ message: 'state invalid' })

    expect(session.getStatus().isUnlocked).toBe(false)
    expect(events).toEqual(['cleared'])
  })

  test('concurrent creates with one key create one wallet and share its outcome', async () => {
    let creates = 0
    const { events, session } = setup({
      onCreate: async () => {
        creates += 1
      },
    })

    const [first, second] = await Promise.all([
      session.create({ seedMaterial: SEED, idempotencyKey: KEY }),
      session.create({ seedMaterial: SEED, idempotencyKey: KEY }),
    ])

    expect(first).toMatchObject({ hasVault: true, isUnlocked: true })
    expect(second).toEqual(first)
    expect(creates).toBe(1)
    expect(events).toEqual(['unlocked'])
  })

  test('repeating a succeeded key reports the current status instead of failing', async () => {
    const { session } = setup()

    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })
    session.lock()

    expect(await session.create({ seedMaterial: SEED, idempotencyKey: KEY })).toMatchObject({
      hasVault: true,
      isUnlocked: false,
    })
  })

  test('another key cannot create over an existing wallet', async () => {
    const { session } = setup()

    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })

    expect(
      await rejectionOf(session.create({ seedMaterial: SEED, idempotencyKey: 'create-2' })),
    ).toMatchObject({ code: 'vault-exists' })
  })

  test('a failed key may try again', async () => {
    let failCreate = true
    const { session } = setup({
      onCreate: async () => {
        if (failCreate) throw new Error('chain store failed')
      },
    })

    expect(
      await rejectionOf(session.create({ seedMaterial: SEED, idempotencyKey: KEY })),
    ).toMatchObject({ message: 'chain store failed' })

    failCreate = false

    expect(await session.create({ seedMaterial: SEED, idempotencyKey: KEY })).toMatchObject({
      hasVault: true,
      isUnlocked: true,
    })
  })

  test('reset forgets succeeded keys', async () => {
    const { session } = setup()

    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })
    await session.reset()

    expect(await session.create({ seedMaterial: SEED, idempotencyKey: KEY })).toMatchObject({
      hasVault: true,
      isUnlocked: true,
    })
  })

  test('an empty idempotency key creates nothing', async () => {
    const { session } = setup()

    expect(
      await rejectionOf(session.create({ seedMaterial: SEED, idempotencyKey: '' })),
    ).toMatchObject({ message: 'Missing idempotency key' })
    expect(session.getStatus().hasVault).toBe(false)
  })

  test('an empty seed creates nothing', async () => {
    const { session } = setup()

    expect(
      await rejectionOf(session.create({ seedMaterial: '', idempotencyKey: KEY })),
    ).toMatchObject({
      message: 'Missing seed material',
    })
    expect(session.getStatus().hasVault).toBe(false)
  })

  test('reset removes the vault and its data key and announces the lock', async () => {
    const { events, kv, secureKeys, session } = setup()

    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })
    events.length = 0

    expect(await session.reset()).toEqual({ hasVault: false, isUnlocked: false })
    expect(kv.getAllKeys().some(key => key.startsWith(SECURE_VAULT_STORAGE_PREFIX))).toBe(false)
    expect(secureKeys.entries.size).toBe(0)
    expect(events).toEqual(['cleared', 'locked'])
  })
})

describe('auto-lock', () => {
  test('locks only after the configured idle time since the last activity', async () => {
    const { clock, session } = setup()

    session.setAutoLockMinutes(5)
    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })

    clock.advance(4 * 60_000)
    session.touchActivity()
    clock.advance(4 * 60_000)
    expect(await session.enforceAutoLock()).toBe(false)
    expect(session.getStatus().isUnlocked).toBe(true)

    clock.advance(60_000)
    expect(await session.enforceAutoLock()).toBe(true)
    expect(session.getStatus().isUnlocked).toBe(false)
  })

  test('defaults to 15 minutes', async () => {
    const { clock, session } = setup()

    expect(session.getAutoLockMinutes()).toBe(15)
    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })

    clock.advance(15 * 60_000 - 1)
    expect(await session.enforceAutoLock()).toBe(false)
    clock.advance(1)
    expect(await session.enforceAutoLock()).toBe(true)
  })

  test('never locks when set to 0', async () => {
    const { clock, session } = setup()

    expect(session.setAutoLockMinutes(0)).toBe(0)
    await session.create({ seedMaterial: SEED, idempotencyKey: KEY })

    clock.advance(24 * 60 * 60_000)
    expect(await session.enforceAutoLock()).toBe(false)
    expect(session.getStatus().isUnlocked).toBe(true)
  })

  test('an unsupported delay persists the default', () => {
    const { session } = setup()

    expect(session.setAutoLockMinutes(7)).toBe(15)
    expect(session.setAutoLockMinutes(60)).toBe(60)
    expect(session.getAutoLockMinutes()).toBe(60)
  })
})
