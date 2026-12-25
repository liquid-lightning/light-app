import type { WalletEvents } from '../ports'
import type { ChainStoreState, StoredChainRecord } from './chain-store/ChainStoreState'
import type { SecureChainStore } from './chain-store/secureChainStore'
import type { ChainFamilyModule } from './ChainFamilyModule'
import type { ChainDraftOf, ChainId, ChainRecord, ChainRecordOf } from './ChainRecord'
import { ChainSettingsError } from './errors'
import { CHAIN_FAMILIES, type ChainFamily, type ChainFamilyModels } from './families'
import { isTestChain } from './mainChains'
import type {
  AddChainInput,
  AddChainResult,
  ChainsState,
  RemoveChainInput,
  SetChainShownInput,
  SetTestNetworksInput,
  UpdateChainInput,
} from './types'

export type ChainsService = {
  addChain: (input: AddChainInput) => Promise<AddChainResult>
  getState: () => Promise<ChainsState>
  /** Removing the last test network shown brings back the built-in ones. */
  removeChain: (input: RemoveChainInput) => Promise<ChainsState>
  /**
   * Turns one network on or off beside the others of its kind, main or test, and emits
   * `chainChanged`. It counts once its kind shows; the last one on cannot be turned off.
   */
  setChainShown: (input: SetChainShownInput) => Promise<ChainsState>
  /** Shows the main networks or the test ones, those last on, and emits `chainChanged`. */
  setTestNetworks: (input: SetTestNetworksInput) => Promise<ChainsState>
  updateChain: (input: UpdateChainInput) => Promise<ChainsState>
}

/** What the chains service reads of each family: its networks and how a network is named. */
export type ChainFamilyNetworks<F extends ChainFamily> = Pick<
  ChainFamilyModule<F>,
  'builtInChains' | 'chainSettingsSchema' | 'identifyChain'
>

export type ChainFamilyNetworksRegistry = { [F in ChainFamily]: ChainFamilyNetworks<F> }

/** The wallet's networks: built-in chains of every family plus the stored custom ones. */
export function createChainsService({
  chainStore,
  events,
  families,
}: {
  chainStore: SecureChainStore
  events: WalletEvents
  families: ChainFamilyNetworksRegistry
}): ChainsService {
  const builtInChains: ChainRecord[] = CHAIN_FAMILIES.flatMap(
    (family): readonly ChainRecord[] => families[family].builtInChains,
  )

  const settingsOf = <F extends ChainFamily>(
    family: F,
    chain: { name: string; settings: unknown },
  ): ChainFamilyModels[F]['chainSettings'] => {
    const parsed = families[family].chainSettingsSchema.safeParse(chain.settings)

    if (!parsed.success) {
      throw new Error(`The settings of the network ${chain.name} do not fit its family.`)
    }

    return parsed.data
  }

  const recordOf = <F extends ChainFamily>(
    family: F,
    { id, name, settings }: Omit<StoredChainRecord, 'family'>,
  ): ChainRecord =>
    // `settings` are the family's own (its schema read them), so the record is of that family.
    ({
      family,
      id,
      name,
      settings: settingsOf(family, { name, settings }),
    }) as ChainRecord

  /** Every network of the wallet: the built-in ones as edited, then the custom ones. */
  const chainsOf = (store: ChainStoreState): ChainRecord[] => {
    const byId = new Map(builtInChains.map(chain => [chain.id, chain]))

    for (const stored of Object.values(store.chains)) {
      byId.set(stored.id, recordOf(stored.family, stored))
    }

    return [...byId.values()]
  }

  const isBuiltIn = (chainId: ChainId) => builtInChains.some(({ id }) => id === chainId)

  /** The test networks turned on; the built-in ones until some are, or once none is left. */
  const shownTestChainsOf = (store: ChainStoreState, chains: ChainRecord[]): ChainRecord[] => {
    const testChains = chains.filter(({ id }) => isTestChain(id))
    const shown = testChains.filter(({ id }) => store.testChainIds.includes(id))

    return shown.length > 0 ? shown : testChains.filter(({ id }) => isBuiltIn(id))
  }

  /** The main networks not turned off; every one should none be left. */
  const shownMainChainsOf = (store: ChainStoreState, chains: ChainRecord[]): ChainRecord[] => {
    const mainChains = chains.filter(({ id }) => !isTestChain(id))
    const shown = mainChains.filter(({ id }) => !store.hiddenMainChainIds.includes(id))

    return shown.length > 0 ? shown : mainChains
  }

  const stateOf = (store: ChainStoreState): ChainsState => {
    const chains = chainsOf(store)
    const shown = store.isTest ? shownTestChainsOf(store, chains) : shownMainChainsOf(store, chains)

    return {
      chains,
      isTest: store.isTest,
      selected: CHAIN_FAMILIES.flatMap(family =>
        shown.filter(chain => chain.family === family).map(({ id }) => id),
      ),
    }
  }

  const getState = async (): Promise<ChainsState> =>
    stateOf(await chainStore.getUnlockedChainStoreState())

  /** The id of the network `chain` reaches, read through its family; `previous` on an edit. */
  const identify = <F extends ChainFamily>(
    chain: ChainDraftOf<F>,
    previous?: ChainRecordOf<F>,
  ): Promise<ChainId> =>
    families[chain.family].identifyChain(
      { ...chain, settings: settingsOf(chain.family, chain) },
      previous,
    )

  return {
    addChain: async ({ chain }) => {
      const id = await identify(chain)
      const known = await getState()

      if (known.chains.some(candidate => candidate.id === id)) {
        throw new ChainSettingsError('chain-exists', `This network already exists: ${id}`, {
          chainId: id,
        })
      }

      const added = recordOf(chain.family, { ...chain, id })

      await chainStore.setUnlockedChainRecord(added)

      return { chainId: added.id, chains: await getState() }
    },
    getState,
    removeChain: async ({ chainId }) => {
      if (isBuiltIn(chainId)) {
        throw new Error(`Built-in networks cannot be removed: ${chainId}`)
      }

      const store = await chainStore.getUnlockedChainStoreState()
      const removed = store.chains[chainId]

      if (!removed) throw new Error(`Unknown chain: ${chainId}`)

      await chainStore.removeUnlockedChainRecord(chainId)

      return getState()
    },
    setChainShown: async ({ chainId, isShown }) => {
      const store = await chainStore.updateUnlockedSelection(state => {
        const chains = chainsOf(state)

        if (!chains.some(({ id }) => id === chainId)) {
          throw new Error(`Unknown network: ${chainId}`)
        }

        const isTest = isTestChain(chainId)
        const shownOf = isTest ? shownTestChainsOf : shownMainChainsOf
        const others = shownOf(state, chains).flatMap(({ id }) => (id === chainId ? [] : [id]))

        if (!isShown && others.length === 0) {
          throw new Error('The last network shown cannot be turned off.')
        }

        if (isTest) return { testChainIds: isShown ? [...others, chainId] : others }

        const hidden = state.hiddenMainChainIds.filter(id => id !== chainId)

        return { hiddenMainChainIds: isShown ? hidden : [...hidden, chainId] }
      })

      events.emit('chainChanged', { chainId })

      return stateOf(store)
    },
    setTestNetworks: async ({ isTest }) => {
      const store = await chainStore.updateUnlockedSelection(() => ({ isTest }))

      events.emit('chainChanged')

      return stateOf(store)
    },
    updateChain: async ({ chain }) => {
      const known = await getState()
      const existing = known.chains.find(candidate => candidate.id === chain.id)

      if (!existing) throw new Error(`Unknown chain: ${chain.id}`)

      if (existing.family !== chain.family) {
        throw new Error(`Chain family mismatch for ${chain.id}.`)
      }

      const servedId = await identify(chain, existing)

      if (servedId !== chain.id) {
        throw new ChainSettingsError(
          'chain-mismatch',
          `The backend serves another network than ${chain.id}.`,
          { chainId: servedId },
        )
      }

      await chainStore.setUnlockedChainRecord(recordOf(chain.family, chain))

      return getState()
    },
  }
}
