import { expect, test } from 'bun:test'

import { z } from 'zod'

import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../testing/memoryPorts'
import { rejectionOf } from '../../testing/rejection'
import { createSecureVault } from '../createSecureVault'
import { createSecureJsonStore } from './createSecureJsonStore'

const counterSchema = z.object({ count: z.number(), version: z.literal(2) })

type Counter = z.infer<typeof counterSchema>

async function setup() {
  const vault = createSecureVault({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    kv: createMemoryKeyValueStore(),
    secureKeys: createMemorySecureKeyStore(),
  })
  const store = createSecureJsonStore<Counter>({
    key: 'counter',
    migrate: value => {
      const record = value as { version: number; total?: number }

      if (record.version === 1) return { count: record.total, version: 2 }
      if (record.version === 2) return record

      throw new Error(`Unknown counter version: ${record.version}`)
    },
    parse: value => counterSchema.parse(value),
    storage: vault.storage,
  })

  await vault.create()

  return { store, vault }
}

test('a record of an earlier version is migrated on read', async () => {
  const { store, vault } = await setup()

  await vault.storage().setItem('counter', JSON.stringify({ total: 4, version: 1 }))

  expect(await store.get()).toEqual({ count: 4, version: 2 })
  expect(await store.update(value => ({ count: (value?.count ?? 0) + 1, version: 2 }))).toEqual({
    count: 5,
    version: 2,
  })
})

test('an unknown version or an invalid record is rejected, not read as missing', async () => {
  const { store, vault } = await setup()

  await vault.storage().setItem('counter', JSON.stringify({ version: 9 }))
  expect(await rejectionOf(store.get())).toMatchObject({ message: 'Unknown counter version: 9' })

  await vault.storage().setItem('counter', JSON.stringify({ count: 'x', version: 2 }))
  expect(await rejectionOf(store.get())).toBeInstanceOf(Error)
})

test('concurrent updates of one key do not lose writes', async () => {
  const { store, vault } = await setup()
  const otherStoreOnSameKey = createSecureJsonStore<Counter>({
    key: 'counter',
    migrate: value => value,
    parse: value => counterSchema.parse(value),
    storage: vault.storage,
  })
  const increment = (value: Counter | null): Counter => ({
    count: (value?.count ?? 0) + 1,
    version: 2,
  })

  await Promise.all([
    ...Array.from({ length: 10 }, () => store.update(increment)),
    ...Array.from({ length: 10 }, () => otherStoreOnSameKey.update(increment)),
  ])

  expect(await store.require()).toEqual({ count: 20, version: 2 })
})

test('a missing item resolves null for get and rejects for require', async () => {
  const { store } = await setup()

  expect(await store.get()).toBeNull()
  expect(await rejectionOf(store.require())).toMatchObject({
    message: 'Wallet item is missing: counter',
  })
})

test('the default storage is the unlocked vault, so a locked vault rejects', async () => {
  const { store, vault } = await setup()

  await store.set({ count: 1, version: 2 })
  vault.lock()

  expect(await rejectionOf(store.get())).toMatchObject({ code: 'locked' })
  expect(await rejectionOf(store.update(value => value ?? { count: 0, version: 2 }))).toMatchObject(
    { code: 'locked' },
  )
})
