import type { WalletEvents } from '../ports'
import { addUnlockedChainRecord, type ChainGroupSource } from './chain-store/addChainRecord'
import type { SecureChainStore } from './chain-store/secureChainStore'
import type { ChainId, ChainRecord } from './ChainRecord'
import { ChainSettingsError } from './errors'
import type {
  AddChainInput,
  AddChainResult,
  ChainsState,
  RemoveChainInput,
  SetSelectedChainInput,
  UpdateChainInput,
} from './types'

export type ChainsService = {
  addChain: (input: AddChainInput) => Promise<AddChainResult>
  getState: () => Promise<ChainsState>
  removeChain: (input: RemoveChainInput) => Promise<ChainsState>
  setSelected: (input: SetSelectedChainInput) => Promise<ChainsState>
  updateChain: (input: UpdateChainInput) => Promise<ChainsState>
}

/** The wallet's networks: built-in chains of every group plus the stored custom ones. */
export function createChainsService({
  chainGroups,
  chainStore,
  events,
}: {
  chainGroups: readonly ChainGroupSource[]
  chainStore: SecureChainStore
  events: WalletEvents
}): ChainsService {
  const getState = async (): Promise<ChainsState> => {
    const store = await chainStore.getUnlockedChainStoreState()
    const byId = new Map<ChainId, ChainRecord>()

    for (const group of chainGroups) {
      for (const chain of group.chains) byId.set(chain.id, chain)
    }

    for (const chain of Object.values(store.chains)) byId.set(chain.id, chain)

    const [firstGroup] = chainGroups

    if (!firstGroup?.chains[0]) {
      throw new Error('The wallet has no built-in network.')
    }

    const selectedChainId = store.selectedChainIds[firstGroup.id] ?? firstGroup.chains[0].id

    return { chains: [...byId.values()], selectedChainId }
  }

  return {
    addChain: async ({ chain }) => {
      const added = await addUnlockedChainRecord(chainStore, chain, chainGroups)

      return { chainId: added.id, chains: await getState() }
    },
    getState,
    removeChain: async ({ chainId }) => {
      const isBuiltIn = chainGroups.some(group =>
        group.chains.some(candidate => candidate.id === chainId),
      )

      if (isBuiltIn) throw new Error(`Built-in networks cannot be removed: ${chainId}`)

      const store = await chainStore.getUnlockedChainStoreState()
      const removed = store.chains[chainId]

      if (!removed) throw new Error(`Unknown chain: ${chainId}`)

      await chainStore.removeUnlockedChainRecord(chainId)

      if (store.selectedChainIds[removed.chainGroupId] === chainId) {
        const group = chainGroups.find(candidate => candidate.id === removed.chainGroupId)
        const fallback = group?.chains[0]

        if (group && fallback) await chainStore.setUnlockedSelectedChainId(group.id, fallback.id)
      }

      return getState()
    },
    setSelected: async ({ chainId }) => {
      const known = await getState()
      const chain = known.chains.find(candidate => candidate.id === chainId)

      if (!chain) throw new Error(`Unknown chain: ${chainId}`)

      await chainStore.setUnlockedSelectedChainId(chain.chainGroupId, chainId)

      events.emit('chainChanged', { chainId })

      return getState()
    },
    updateChain: async ({ chain }) => {
      const known = await getState()
      const existing = known.chains.find(candidate => candidate.id === chain.id)

      if (!existing) throw new Error(`Unknown chain: ${chain.id}`)

      if (existing.chainGroupId !== chain.chainGroupId) {
        throw new Error(`Chain group mismatch for ${chain.id}.`)
      }

      const group = chainGroups.find(candidate => candidate.id === chain.chainGroupId)
      const servedId = await group?.identifyChain(chain, existing)

      if (servedId !== chain.id) {
        throw new ChainSettingsError(
          'chain-mismatch',
          `The backend serves another network than ${chain.id}.`,
          servedId === undefined ? {} : { chainId: servedId },
        )
      }

      await chainStore.setUnlockedChainRecord(chain)

      return getState()
    },
  }
}
