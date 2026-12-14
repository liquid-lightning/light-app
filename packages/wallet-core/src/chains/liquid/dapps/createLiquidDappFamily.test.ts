import { expect, test } from 'bun:test'

import type { DappRequester } from '../../../dapps/contract'
import type { WalletEventName } from '../../../ports'
import { rejectionOf } from '../../../testing/rejection'
import { createEmptyChainStoreState } from '../../chain-store/ChainStoreState'
import type { SecureChainStore } from '../../chain-store/secureChainStore'
import type { ChainRecord } from '../../ChainRecord'
import { liquidRpcMethods } from '../application/liquidRpcMethods'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { LIQUID_CHAIN_GROUP_ID } from '../chains/LiquidChainRecord'
import type { LiquidChainGroup } from '../contract'
import { LIQUID_TESTNET_CHAIN_ID } from '../domain/LiquidChain'
import { isLiquidAddChainConfirmationData } from './addChainConfirmation'
import { createLiquidDappFamily, type LiquidDappFamilyDependencies } from './createLiquidDappFamily'

const REQUESTER: DappRequester = { origin: 'https://app.example.org', verification: 'verified' }

function setup() {
  let state = createEmptyChainStoreState(0)
  const chainStore = {
    getUnlockedChainStoreState: async () => state,
    setUnlockedChainRecord: async (chain: ChainRecord) => {
      state = { ...state, chains: { ...state.chains, [chain.id]: chain } }

      return state
    },
  } as unknown as SecureChainStore
  const emitted: WalletEventName[] = []
  const family = createLiquidDappFamily({
    // Chains, networks and events read none of these.
    ...({} as Pick<
      LiquidDappFamilyDependencies,
      'accounts' | 'confirm' | 'keyManager' | 'portfolio'
    >),
    chainGroup: {
      chains: createBuiltInLiquidChains(),
      id: LIQUID_CHAIN_GROUP_ID,
      walletRpcDispatcher: { methods: liquidRpcMethods.map(method => method.id) },
    } as unknown as LiquidChainGroup,
    chainStore,
    events: { emit: event => emitted.push(event) },
    random: crypto,
  })

  return { emitted, family, stored: () => state.chains }
}

test('a network a dapp adds is shown on the Liquid page, then stored and announced only once committed', async () => {
  const { emitted, family, stored } = setup()

  if (!family.prepareChainAddition) throw new Error('Liquid dapps add networks.')

  const prepared = await family.prepareChainAddition({
    method: 'wallet_addChain',
    params: { name: 'Dapp regtest', settings: { backend: { url: 'https://esplora.example.org' } } },
    requester: REQUESTER,
  })

  expect(isLiquidAddChainConfirmationData(prepared.confirmation) && prepared.confirmation).toEqual({
    backendUrl: 'https://esplora.example.org',
    kind: 'liquid.addChain',
    name: 'Dapp regtest',
    network: 'regtest',
    requester: REQUESTER,
    waterfalls: false,
  })
  expect(emitted).toEqual([])

  const { chainId } = await prepared.commit()

  expect(Object.keys(stored())).toEqual([chainId])
  expect(emitted).toEqual(['chainsUpdated'])
  expect(await family.resolveChain(chainId)).not.toBeNull()
})

test('the family owns the built-in Liquid chains only', async () => {
  const { family } = setup()

  expect(await family.resolveChain(LIQUID_TESTNET_CHAIN_ID)).not.toBeNull()
  expect(await family.resolveChain('bip122:000000000019d6689c085ae165831e93')).toBeNull()
})

test('a switch names its chain, and a wallet change is followed by the descriptor event Jetty sends', async () => {
  const { family } = setup()

  expect(
    family.parseSwitchChain?.('wallet_switchChain', { chainId: LIQUID_TESTNET_CHAIN_ID }),
  ).toBe(LIQUID_TESTNET_CHAIN_ID)
  expect(
    await rejectionOf(
      Promise.resolve().then(() => family.parseSwitchChain?.('wallet_switchChain', {})),
    ),
  ).toMatchObject({ code: -32602 })
  expect(family.followUpEvents?.('accounts', LIQUID_TESTNET_CHAIN_ID)).toEqual([
    { data: {}, name: 'bip122_walletDescriptorChanged' },
  ])
  expect(family.followUpEvents?.('chain', LIQUID_TESTNET_CHAIN_ID)).toEqual([
    { data: { chainId: LIQUID_TESTNET_CHAIN_ID }, name: 'bip122_walletDescriptorChanged' },
  ])
})

test('the family offers the methods its router serves and the chain requests, nothing more', () => {
  const { family } = setup()
  const offered = family.methods.map(method => method.id)

  expect(offered).not.toContain('processConfidentialTransaction')
  expect([...offered].sort()).toEqual(
    [...liquidRpcMethods.map(method => method.id), 'wallet_addChain', 'wallet_switchChain'].sort(),
  )
})
