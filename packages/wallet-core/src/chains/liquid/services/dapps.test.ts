import { expect, test } from 'bun:test'

import type { WalletEventName } from '../../../ports'
import { createEmptyChainStoreState } from '../../chain-store/ChainStoreState'
import type { SecureChainStore } from '../../chain-store/secureChainStore'
import type { ChainRecord } from '../../ChainRecord'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { LIQUID_CHAIN_GROUP_ID } from '../chains/LiquidChainRecord'
import type { LiquidChainGroup } from '../contract'
import { createLiquidDapps, type LiquidDappsDependencies } from './dapps'

test('a network a dapp adds is stored and announced to the app only once committed', async () => {
  let state = createEmptyChainStoreState(0)
  const chainStore = {
    getUnlockedChainStoreState: async () => state,
    setUnlockedChainRecord: async (chain: ChainRecord) => {
      state = { ...state, chains: { ...state.chains, [chain.id]: chain } }

      return state
    },
  } as unknown as SecureChainStore
  const emitted: WalletEventName[] = []
  const { prepareChainAddition } = createLiquidDapps({
    // Adding a network reads none of these.
    ...({} as Pick<LiquidDappsDependencies, 'accounts' | 'confirm' | 'keyManager' | 'portfolio'>),
    chainGroup: {
      chains: createBuiltInLiquidChains(),
      id: LIQUID_CHAIN_GROUP_ID,
    } as unknown as LiquidChainGroup,
    chainStore,
    events: { emit: event => emitted.push(event) },
    random: crypto,
  })

  if (!prepareChainAddition) throw new Error('Liquid dapps add networks.')

  const prepared = await prepareChainAddition({
    name: 'Dapp regtest',
    settings: { backend: { url: 'https://esplora.example.org' } },
  })

  expect(emitted).toEqual([])

  const chainId = await prepared.commit()

  expect(Object.keys(state.chains)).toEqual([chainId])
  expect(emitted).toEqual(['chainsUpdated'])
})
