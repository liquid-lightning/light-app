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

const counterSchema = z.object({ count: z.number(), version: z.literal(1) })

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
    parse: value => counterSchema.parse(value),
    storage: vault.storage,
  })

  await vault.create()

  return { store, vault }
}

test('an unknown version or an invalid record is rejected, not read as missing', async () => {
  const { store, vault } = await setup()

  await vault.storage().setItem('counter', JSON.stringify({ count: 1, version: 9 }))
  expect(await rejectionOf(store.get())).toBeInstanceOf(Error)

  await vault.storage().setItem('counter', JSON.stringify({ count: 'x', version: 1 }))
  expect(await rejectionOf(store.get())).toBeInstanceOf(Error)
})

test('concurrent updates of one key do not lose writes', async () => {
  const { store, vault } = await setup()
  const otherStoreOnSameKey = createSecureJsonStore<Counter>({
    key: 'counter',
    parse: value => counterSchema.parse(value),
    storage: vault.storage,
  })
  const increment = (value: Counter | null): Counter => ({
    count: (value?.count ?? 0) + 1,
    version: 1,
  })

  await Promise.all([
    ...Array.from({ length: 10 }, () => store.update(increment)),
    ...Array.from({ length: 10 }, () => otherStoreOnSameKey.update(increment)),
  ])

  expect(await store.require()).toEqual({ count: 20, version: 1 })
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

  await store.set({ count: 1, version: 1 })
  vault.lock()

  expect(await rejectionOf(store.get())).toMatchObject({ code: 'locked' })
  expect(await rejectionOf(store.update(value => value ?? { count: 0, version: 1 }))).toMatchObject(
    { code: 'locked' },
  )
})
