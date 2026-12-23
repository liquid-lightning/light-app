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
  SetSelectedChainInput,
  SetTestNetworksInput,
  UpdateChainInput,
} from './types'

export type ChainsService = {
  addChain: (input: AddChainInput) => Promise<AddChainResult>
  getState: () => Promise<ChainsState>
  /** A removed selected network gives way to its family's first built-in test network. */
  removeChain: (input: RemoveChainInput) => Promise<ChainsState>
  /**
   * Selects the chain for its family and emits `chainChanged`. Real and test coins never mix: the
   * other families move with it, to their main network, or to the test one they last had.
   */
  setSelected: (input: SetSelectedChainInput) => Promise<ChainsState>
  /**
   * Selects every family's main network, or the test one it last had, and emits `chainChanged`.
   */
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

  const builtInOf = (family: ChainFamily, isTest: boolean): ChainId => {
    const chain = families[family].builtInChains.find(({ id }) => isTestChain(id) === isTest)

    if (!chain) throw new Error(`The ${family} family lacks a built-in network.`)

    return chain.id
  }

  /** `chainIdOf` each family. */
  const byFamily = (chainIdOf: (family: ChainFamily) => ChainId) =>
    Object.fromEntries(
      CHAIN_FAMILIES.map(family => [family, chainIdOf(family)]),
    ) as ChainsState['selected']

  /** Each family's test network: the one it has selected, else the one it last had, else built in. */
  const testChainsOf = (store: ChainStoreState, known: ReadonlyMap<ChainId, ChainRecord>) =>
    byFamily(family => {
      const picked = [store.selectedChainIds[family], store.testChainIds[family]].find(
        id => id !== undefined && isTestChain(id) && known.get(id)?.family === family,
      )

      return picked ?? builtInOf(family, true)
    })

  const getState = async (): Promise<ChainsState> => {
    const store = await chainStore.getUnlockedChainStoreState()
    const byId = new Map<ChainId, ChainRecord>()

    for (const chain of builtInChains) byId.set(chain.id, chain)

    for (const stored of Object.values(store.chains)) {
      byId.set(stored.id, recordOf(stored.family, stored))
    }

    // One family on a test network puts all of them there, so no real coin shows beside a test one.
    const isTest = Object.values(store.selectedChainIds).some(isTestChain)

    return {
      chains: [...byId.values()],
      isTest,
      selected: isTest ? testChainsOf(store, byId) : byFamily(family => builtInOf(family, false)),
    }
  }

  const select = async (
    { isTest }: SetTestNetworksInput,
    picked?: ChainRecord,
  ): Promise<ChainsState> => {
    const { chains } = await getState()
    const testChainIds = {
      ...testChainsOf(
        await chainStore.getUnlockedChainStoreState(),
        new Map(chains.map(chain => [chain.id, chain])),
      ),
      ...(isTest && picked && { [picked.family]: picked.id }),
    }

    await chainStore.setUnlockedSelection({
      selectedChainIds: isTest ? testChainIds : byFamily(family => builtInOf(family, false)),
      testChainIds,
    })

    events.emit('chainChanged', { chainId: picked?.id })

    return getState()
  }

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
      if (builtInChains.some(candidate => candidate.id === chainId)) {
        throw new Error(`Built-in networks cannot be removed: ${chainId}`)
      }

      const store = await chainStore.getUnlockedChainStoreState()
      const removed = store.chains[chainId]

      if (!removed) throw new Error(`Unknown chain: ${chainId}`)

      await chainStore.removeUnlockedChainRecord(chainId)

      return getState()
    },
    setSelected: async ({ chainId }) => {
      const known = await getState()
      const chain = known.chains.find(candidate => candidate.id === chainId)

      if (!chain) throw new Error(`Unknown chain: ${chainId}`)

      return select({ isTest: isTestChain(chainId) }, chain)
    },
    setTestNetworks: input => select(input),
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
