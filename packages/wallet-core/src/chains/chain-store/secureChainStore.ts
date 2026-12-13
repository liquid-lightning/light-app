import type { Clock } from '../../ports'
import type { SecureJsonStore } from '../../vault/json-store/SecureJsonStore'
import type { SecureVaultStorage } from '../../vault/types'
import type { ChainGroupId, ChainId, ChainRecord } from '../ChainRecord'
import {
  createEmptyChainStoreState,
  migrateChainStoreState,
  parseChainStoreState,
  type ChainStoreState,
} from './ChainStoreState'

/** The vault item holding the chain store: pass it to `createSecureJsonStore` with the storage. */
export const CHAIN_STORE_RECORD = {
  key: 'chains:store',
  migrate: migrateChainStoreState,
  parse: parseChainStoreState,
} as const

/**
 * Custom chain records and the selected chain per group, in the vault. Every method takes an
 * optional explicit storage (used while a session is being created); otherwise the json store's
 * default (the unlocked vault) applies.
 */
export type SecureChainStore = {
  getUnlockedChainRecord: (
    chainId: ChainId,
    storage?: SecureVaultStorage,
  ) => Promise<ChainRecord | null>
  getUnlockedChainStoreState: (storage?: SecureVaultStorage) => Promise<ChainStoreState>
  removeUnlockedChainRecord: (
    chainId: ChainId,
    storage?: SecureVaultStorage,
  ) => Promise<ChainStoreState>
  setUnlockedChainRecord: (
    chain: ChainRecord,
    storage?: SecureVaultStorage,
  ) => Promise<ChainStoreState>
  setUnlockedSelectedChainId: (
    chainGroupId: ChainGroupId,
    chainId: ChainId,
    storage?: SecureVaultStorage,
  ) => Promise<ChainStoreState>
}

export function createSecureChainStore({
  clock,
  store,
}: {
  clock: Clock
  store: SecureJsonStore<ChainStoreState>
}): SecureChainStore {
  const update = (
    change: (state: ChainStoreState) => Omit<ChainStoreState, 'updatedAt'>,
    storage?: SecureVaultStorage,
  ) =>
    store.update(state => {
      const now = clock.now()

      return { ...change(state ?? createEmptyChainStoreState(now)), updatedAt: now }
    }, storage)

  const getUnlockedChainStoreState = async (
    storage?: SecureVaultStorage,
  ): Promise<ChainStoreState> => {
    const state = await store.get(storage)

    if (state) {
      return state
    }

    return store.set(createEmptyChainStoreState(clock.now()), storage)
  }

  return {
    getUnlockedChainRecord: async (chainId, storage) =>
      (await getUnlockedChainStoreState(storage)).chains[chainId] ?? null,
    getUnlockedChainStoreState,
    removeUnlockedChainRecord: (chainId, storage) =>
      update(
        state => ({
          ...state,
          chains: Object.fromEntries(Object.entries(state.chains).filter(([id]) => id !== chainId)),
        }),
        storage,
      ),
    setUnlockedChainRecord: (chain, storage) =>
      update(state => ({ ...state, chains: { ...state.chains, [chain.id]: chain } }), storage),
    setUnlockedSelectedChainId: (chainGroupId, chainId, storage) =>
      update(
        state => ({
          ...state,
          selectedChainIds: { ...state.selectedChainIds, [chainGroupId]: chainId },
        }),
        storage,
      ),
  }
}
