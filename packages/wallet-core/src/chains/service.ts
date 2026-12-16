import type { WalletEvents } from '../ports'
import type { StoredChainRecord } from './chain-store/ChainStoreState'
import type { SecureChainStore } from './chain-store/secureChainStore'
import type { ChainFamilyModule } from './ChainFamilyModule'
import type { ChainDraftOf, ChainId, ChainRecord, ChainRecordOf } from './ChainRecord'
import { ChainSettingsError } from './errors'
import { CHAIN_FAMILIES, type ChainFamily, type ChainFamilyModels } from './families'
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
  /** Selects the chain for its family and emits `chainChanged`. */
  setSelected: (input: SetSelectedChainInput) => Promise<ChainsState>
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

  const firstBuiltIn = (family: ChainFamily): ChainRecord => {
    const [first] = families[family].builtInChains

    if (!first) throw new Error(`The ${family} family has no built-in network.`)

    return first
  }

  const getState = async (): Promise<ChainsState> => {
    const store = await chainStore.getUnlockedChainStoreState()
    const byId = new Map<ChainId, ChainRecord>()

    for (const chain of builtInChains) byId.set(chain.id, chain)

    for (const stored of Object.values(store.chains)) {
      byId.set(stored.id, recordOf(stored.family, stored))
    }

    const selectedOf = (family: ChainFamily): ChainId => {
      const selectedId = store.selectedChainIds[family]

      return selectedId !== undefined && byId.get(selectedId)?.family === family
        ? selectedId
        : firstBuiltIn(family).id
    }

    return {
      chains: [...byId.values()],
      selected: Object.fromEntries(
        CHAIN_FAMILIES.map(family => [family, selectedOf(family)]),
      ) as ChainsState['selected'],
    }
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

      if (store.selectedChainIds[removed.family] === chainId) {
        await chainStore.setUnlockedSelectedChainId(removed.family, firstBuiltIn(removed.family).id)
      }

      return getState()
    },
    setSelected: async ({ chainId }) => {
      const known = await getState()
      const chain = known.chains.find(candidate => candidate.id === chainId)

      if (!chain) throw new Error(`Unknown chain: ${chainId}`)

      await chainStore.setUnlockedSelectedChainId(chain.family, chainId)

      events.emit('chainChanged', { chainId })

      return getState()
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
