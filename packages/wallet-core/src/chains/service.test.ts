import { describe, expect, test } from 'bun:test'

import { createWalletEvents } from '../shared/createWalletEvents'
import { rejectionOf } from '../testing/rejection'
import { createEmptyChainStoreState } from './chain-store/ChainStoreState'
import type { SecureChainStore } from './chain-store/secureChainStore'
import type { ChainRecord } from './ChainRecord'
import {
  createBuiltInLiquidChains,
  createCustomLiquidChainRecord,
} from './liquid/chains/createBuiltInLiquidChains'
import { createLiquidChainIdentifier } from './liquid/chains/createLiquidChainIdentifier'
import { LIQUID_CHAIN_GROUP_ID } from './liquid/chains/LiquidChainRecord'
import { LIQUID_MAINNET_CHAIN_ID } from './liquid/domain/LiquidChain'
import { createChainsService } from './service'

const CUSTOM_GENESIS = `${'ab'.repeat(16)}${'cd'.repeat(16)}`
const CUSTOM_CHAIN_ID = `bip122:${'ab'.repeat(16)}`
const MAINNET_GENESIS = `${LIQUID_MAINNET_CHAIN_ID.slice('bip122:'.length)}${'00'.repeat(16)}`

/** Backends by URL: each answers its genesis block hash, or fails as given. */
function setup(backends: Record<string, string | Response | Error>) {
  const requested: { headers: HeadersInit | undefined; url: string }[] = []
  const fetch = (async (url: string, init?: RequestInit) => {
    requested.push({ headers: init?.headers, url })

    const answer = backends[url.slice(0, -'/block-height/0'.length)]

    if (answer instanceof Error) throw answer

    return answer instanceof Response
      ? answer
      : new Response(answer ?? '', { status: answer ? 200 : 404 })
  }) as typeof globalThis.fetch
  let state = createEmptyChainStoreState(0)
  const chainStore: SecureChainStore = {
    getUnlockedChainRecord: async chainId => state.chains[chainId] ?? null,
    getUnlockedChainStoreState: async () => state,
    removeUnlockedChainRecord: async () => state,
    setUnlockedChainRecord: async chain => {
      state = { ...state, chains: { ...state.chains, [chain.id]: chain } }

      return state
    },
    setUnlockedSelectedChainId: async () => state,
  }
  const chains = createChainsService({
    chainGroups: [
      {
        chains: createBuiltInLiquidChains(),
        id: LIQUID_CHAIN_GROUP_ID,
        identifyChain: createLiquidChainIdentifier({ fetch }),
      },
    ],
    chainStore,
    events: createWalletEvents(),
  })
  const custom = (url: string, name = 'My node') => {
    const base = createCustomLiquidChainRecord(name)

    return {
      ...base,
      settings: { ...base.settings, backend: { headers: [{ name: 'x-key', value: 'k' }], url } },
    }
  }

  return { chains, custom, requested, stored: () => state.chains }
}

describe('adding a network', () => {
  test("stores it under the CAIP-2 id of its backend's genesis block", async () => {
    const { chains, custom, requested, stored } = setup({
      'https://node.example/api': CUSTOM_GENESIS,
    })

    const added = await chains.addChain({ chain: custom('https://node.example/api/') })

    expect(added.chainId).toBe(CUSTOM_CHAIN_ID)
    expect(added.chains.chains.map(chain => chain.id)).toContain(CUSTOM_CHAIN_ID)
    expect(Object.keys(stored())).toEqual([CUSTOM_CHAIN_ID])
    expect(requested).toEqual([
      { headers: { 'x-key': 'k' }, url: 'https://node.example/api/block-height/0' },
    ])
  })

  test('refuses a network the wallet already has, built-in or added', async () => {
    const { chains, custom } = setup({
      'https://mainnet.example': MAINNET_GENESIS,
      'https://node.example': CUSTOM_GENESIS,
      'https://other.example': CUSTOM_GENESIS,
    })

    expect(
      await rejectionOf(chains.addChain({ chain: custom('https://mainnet.example') })),
    ).toMatchObject({ chainId: LIQUID_MAINNET_CHAIN_ID, code: 'chain-exists' })

    await chains.addChain({ chain: custom('https://node.example') })

    expect(
      await rejectionOf(chains.addChain({ chain: custom('https://other.example') })),
    ).toMatchObject({
      chainId: CUSTOM_CHAIN_ID,
      code: 'chain-exists',
    })
  })

  test('fails as backend-unreachable when the backend does not tell its genesis block', async () => {
    const { chains, custom, stored } = setup({
      'https://down.example': new TypeError('Network request failed'),
      'https://html.example': '<html>',
      'https://teapot.example': new Response('', { status: 418 }),
    })

    for (const url of [
      'https://down.example',
      'https://html.example',
      'https://teapot.example',
      'https://none.example',
    ]) {
      expect(await rejectionOf(chains.addChain({ chain: custom(url) }))).toMatchObject({
        code: 'backend-unreachable',
        name: 'ChainSettingsError',
      })
    }

    expect(stored()).toEqual({})
  })
})

describe('editing a network', () => {
  test('re-checks a changed backend URL and refuses one serving another network', async () => {
    const { chains, custom, stored } = setup({
      'https://mainnet.example': MAINNET_GENESIS,
      'https://mirror.example': CUSTOM_GENESIS,
      'https://node.example': CUSTOM_GENESIS,
    })

    await chains.addChain({ chain: custom('https://node.example') })

    const added = stored()[CUSTOM_CHAIN_ID]!
    const moved = (url: string): ChainRecord => ({ ...custom(url), id: added.id })

    await chains.updateChain({ chain: moved('https://mirror.example') })
    expect(
      await rejectionOf(chains.updateChain({ chain: moved('https://mainnet.example') })),
    ).toMatchObject({ chainId: LIQUID_MAINNET_CHAIN_ID, code: 'chain-mismatch' })
  })

  test('keeps the id without asking the backend when its URL stays', async () => {
    const { chains, custom, requested, stored } = setup({ 'https://node.example': CUSTOM_GENESIS })

    await chains.addChain({ chain: custom('https://node.example') })
    requested.length = 0

    await chains.updateChain({
      chain: { ...custom('https://node.example', 'Renamed'), id: CUSTOM_CHAIN_ID },
    })

    expect(requested).toEqual([])
    expect(stored()[CUSTOM_CHAIN_ID]?.name).toBe('Renamed')
  })
})
