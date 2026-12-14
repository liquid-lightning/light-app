import type { Clock } from '../../ports'
import { isRecord } from '../../shared/guards'
import type {
  CreateSecureJsonStoreInput,
  SecureJsonStore,
} from '../../vault/json-store/SecureJsonStore'
import type { SecureVaultStorage } from '../../vault/types'
import { KEY_MANAGER_STATE_VERSION } from '../state/constants'
import { isKeyManagerState } from '../state/guards'
import type { KeyManagerState, UpdateKeyManagerState } from '../types'

export const KEY_MANAGER_STATE_STORAGE_KEY = 'key-manager:state'

export function parseKeyManagerState(value: unknown): KeyManagerState {
  const version = isRecord(value) ? value.version : undefined

  if (version !== KEY_MANAGER_STATE_VERSION) {
    throw new Error(`Unsupported key manager state version: ${String(version)}`)
  }

  if (!isKeyManagerState(value)) {
    throw new Error('Wallet item does not match the key manager model.')
  }

  return value
}

/** The key-manager json-store input; the composition root adds the session's `storage`. */
export const keyManagerJsonStoreOptions = {
  key: KEY_MANAGER_STATE_STORAGE_KEY,
  parse: parseKeyManagerState,
} satisfies Omit<CreateSecureJsonStoreInput<KeyManagerState>, 'storage'>

export type CreateKeyManagerStoreInput = {
  clock: Clock
  store: SecureJsonStore<KeyManagerState>
}

/**
 * The unlocked key-manager state: loaded on create/unlock, cached in this instance, cleared on
 * lock. Updates are serialized, stamp `updatedAt` from the clock and write through the store.
 */
export type KeyManagerStore = {
  clearUnlockedState: () => void
  getCachedState: () => KeyManagerState | null
  /** Throws while locked. */
  getUnlockedState: () => KeyManagerState
  loadUnlockedState: (storage?: SecureVaultStorage) => Promise<KeyManagerState>
  setUnlockedState: (
    state: KeyManagerState,
    storage?: SecureVaultStorage,
  ) => Promise<KeyManagerState>
  updateUnlockedState: UpdateKeyManagerState
}

export function createKeyManagerStore({
  clock,
  store,
}: CreateKeyManagerStoreInput): KeyManagerStore {
  let unlockedState: KeyManagerState | null = null
  // Bumped by every clear, so a write that finishes after a lock does not refill the cache.
  let generation = 0
  let writeQueue: Promise<unknown> = Promise.resolve()

  function getUnlockedState(): KeyManagerState {
    if (!unlockedState) {
      throw new Error('Wallet is locked')
    }

    return unlockedState
  }

  async function loadUnlockedState(storage?: SecureVaultStorage): Promise<KeyManagerState> {
    const loadGeneration = generation
    const state = await store.require(storage)

    if (loadGeneration === generation) unlockedState = state

    return state
  }

  async function setUnlockedState(
    state: KeyManagerState,
    storage?: SecureVaultStorage,
  ): Promise<KeyManagerState> {
    const setGeneration = generation

    await store.set(state, storage)

    if (setGeneration === generation) unlockedState = state

    return state
  }

  function updateUnlockedState(
    update: (state: KeyManagerState) => KeyManagerState,
  ): Promise<KeyManagerState> {
    const run = writeQueue.then(async () => {
      const updateGeneration = generation
      const now = clock.now()
      const nextState = update(getUnlockedState())
      const updatedState: KeyManagerState = {
        ...nextState,
        accountModel: {
          ...nextState.accountModel,
          updatedAt: now,
        },
        updatedAt: now,
      }

      await store.set(updatedState)

      if (updateGeneration === generation) unlockedState = updatedState

      return updatedState
    })

    writeQueue = run.catch(() => undefined)

    return run
  }

  function clearUnlockedState(): void {
    generation += 1
    unlockedState = null
  }

  return {
    clearUnlockedState,
    getCachedState: () => unlockedState,
    getUnlockedState,
    loadUnlockedState,
    setUnlockedState,
    updateUnlockedState,
  }
}
