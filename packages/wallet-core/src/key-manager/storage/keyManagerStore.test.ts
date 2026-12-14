import { describe, expect, test } from 'bun:test'

import { createSecureJsonStore } from '../../vault/json-store/createSecureJsonStore'
import type { SecureVaultStorage } from '../../vault/types'
import { createLocalRootKeyManagerState } from '../state/local-root'
import type { KeyManagerState } from '../types'
import {
  createKeyManagerStore,
  KEY_MANAGER_STATE_STORAGE_KEY,
  keyManagerJsonStoreOptions,
} from './keyManagerStore'

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'

function createMemoryStorage() {
  const items = new Map<string, string>()
  let heldWrites: Promise<void> | null = null

  const storage: SecureVaultStorage = {
    deleteItem: async key => {
      items.delete(key)
    },
    getItem: async key => items.get(key) ?? null,
    setItem: async (key, value) => {
      // Yield so concurrent writers interleave if they are not serialized.
      await (heldWrites ?? Promise.resolve())
      items.set(key, value)
    },
    updateItem: async (key, update) => {
      const next = update(items.get(key) ?? null)

      items.set(key, next)

      return next
    },
  }

  return {
    items,
    storage,
    /** Holds every write until the returned release function runs. */
    holdWrites: () => {
      const { promise, resolve } = Promise.withResolvers<void>()

      heldWrites = promise

      return () => {
        heldWrites = null
        resolve()
      }
    },
  }
}

function setup() {
  let now = 1_000
  const clock = { now: () => now }
  const memory = createMemoryStorage()
  const createStore = () =>
    createKeyManagerStore({
      clock,
      store: createSecureJsonStore<KeyManagerState>({
        ...keyManagerJsonStoreOptions,
        storage: () => memory.storage,
      }),
    })
  const initial = createLocalRootKeyManagerState(
    { seedMaterial: PHRASE },
    { clock, crypto: globalThis.crypto },
  )

  return {
    createStore,
    initial,
    memory,
    setNow: (value: number) => {
      now = value
    },
  }
}

describe('the key manager store', () => {
  test('is locked until a state is loaded or set', async () => {
    const { createStore, initial } = setup()
    const store = createStore()

    expect(() => store.getUnlockedState()).toThrow('Wallet is locked')

    await store.setUnlockedState(initial)

    expect(store.getUnlockedState()).toEqual(initial)
  })

  test('stamps updates with the clock and persists them for the next unlock', async () => {
    const { createStore, initial, setNow } = setup()
    const store = createStore()

    await store.setUnlockedState(initial)
    setNow(5_000)
    await store.updateUnlockedState(state => ({
      ...state,
      accountModel: { ...state.accountModel, selectedAccountGroupId: undefined },
    }))

    const reloaded = await createStore().loadUnlockedState()

    expect(reloaded.updatedAt).toBe(5_000)
    expect(reloaded.accountModel.updatedAt).toBe(5_000)
    expect(reloaded.accountModel.selectedAccountGroupId).toBeUndefined()
  })

  test('serializes concurrent updates so none is lost', async () => {
    const { createStore, initial } = setup()
    const store = createStore()
    const [groupId] = Object.keys(initial.accountModel.accountGroups) as [
      keyof KeyManagerState['accountModel']['accountGroups'],
    ]
    const rename = (suffix: string) =>
      store.updateUnlockedState(state => {
        const group = state.accountModel.accountGroups[groupId]

        return {
          ...state,
          accountModel: {
            ...state.accountModel,
            accountGroups: {
              ...state.accountModel.accountGroups,
              [groupId]: { ...group, name: `${group.name}${suffix}` },
            },
          },
        }
      })

    await store.setUnlockedState(initial)
    await Promise.all([rename('-a'), rename('-b'), rename('-c')])

    const reloaded = await createStore().loadUnlockedState()

    expect(reloaded.accountModel.accountGroups[groupId]?.name).toBe('Account 1-a-b-c')
  })

  test('does not refill the cache when a write finishes after a lock', async () => {
    const { createStore, initial, memory } = setup()
    const store = createStore()

    await store.setUnlockedState(initial)

    const release = memory.holdWrites()
    let updateRan = false
    const pending = store.updateUnlockedState(state => {
      updateRan = true

      return state
    })

    while (!updateRan) await Promise.resolve()
    store.clearUnlockedState()
    release()
    await pending

    expect(store.getCachedState()).toBeNull()
  })

  test('rejects a stored record of an unknown version', async () => {
    const { createStore, initial, memory } = setup()

    memory.items.set(KEY_MANAGER_STATE_STORAGE_KEY, JSON.stringify({ ...initial, version: 4 }))

    const error = await createStore()
      .loadUnlockedState()
      .catch((reason: unknown) => reason)

    expect(error).toHaveProperty('message', 'Unsupported key manager state version: 4')
  })

  test('loads a version 2 record without its origin-keyed dapp sessions, keeping everything else', async () => {
    const { createStore, initial, memory } = setup()
    const [accountGroupId] = Object.keys(initial.accountModel.accountGroups)
    const v2Session = {
      createdAt: 1_000,
      id: 'dapp-session:legacy',
      origin: 'https://app.example.org',
      scope: {
        accountGroupIds: [accountGroupId],
        chainAccountIds: [],
        chains: ['bip122:a771da8e52ee6ad581ed1e9a99825e5b'],
        events: ['accountsChanged'],
        methods: { getBalance: true },
      },
      updatedAt: 1_000,
    }

    memory.items.set(
      KEY_MANAGER_STATE_STORAGE_KEY,
      JSON.stringify({
        ...initial,
        accountModel: {
          ...initial.accountModel,
          dappSessions: { [v2Session.id]: v2Session },
        },
        version: 2,
      }),
    )

    const loaded = await createStore().loadUnlockedState()

    expect(loaded).toEqual({ ...initial, version: 3 })
  })
})
