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

    expect(await session.create({ seedMaterial: SEED })).toMatchObject({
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

    expect(await rejectionOf(session.create({ seedMaterial: SEED }))).toMatchObject({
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

    await session.create({ seedMaterial: SEED })
    session.lock()
    events.length = 0
    failLoad = true

    expect(await rejectionOf(session.unlock())).toMatchObject({ message: 'state invalid' })

    expect(session.getStatus().isUnlocked).toBe(false)
    expect(events).toEqual(['cleared'])
  })

  test('an empty seed creates nothing', async () => {
    const { session } = setup()

    expect(await rejectionOf(session.create({ seedMaterial: '' }))).toMatchObject({
      message: 'Missing seed material',
    })
    expect(session.getStatus().hasVault).toBe(false)
  })

  test('reset removes the vault and its data key and announces the lock', async () => {
    const { events, kv, secureKeys, session } = setup()

    await session.create({ seedMaterial: SEED })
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
    await session.create({ seedMaterial: SEED })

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
    await session.create({ seedMaterial: SEED })

    clock.advance(15 * 60_000 - 1)
    expect(await session.enforceAutoLock()).toBe(false)
    clock.advance(1)
    expect(await session.enforceAutoLock()).toBe(true)
  })

  test('never locks when set to 0', async () => {
    const { clock, session } = setup()

    expect(session.setAutoLockMinutes(0)).toBe(0)
    await session.create({ seedMaterial: SEED })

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
