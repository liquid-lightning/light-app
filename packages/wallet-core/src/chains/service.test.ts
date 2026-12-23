import { describe, expect, test } from 'bun:test'

import { BITCOIN_MAINNET_CHAIN_ID, BITCOIN_SIGNET_CHAIN_ID } from '@repo/wallet-rpc'

import { createWalletEvents } from '../shared/createWalletEvents'
import { rejectionOf } from '../testing/rejection'
import { loadWalletNativeHost } from '../testing/walletNativeHost'
import { bitcoinChainSettingsSchema } from './bitcoin/chains/BitcoinChainRecord'
import { createBitcoinChainIdentifier } from './bitcoin/chains/createBitcoinChainIdentifier'
import { createBuiltInBitcoinChains } from './bitcoin/chains/createBuiltInBitcoinChains'
import { createEmptyChainStoreState } from './chain-store/ChainStoreState'
import type { SecureChainStore } from './chain-store/secureChainStore'
import type { ChainRecord } from './ChainRecord'
import {
  createBuiltInLiquidChains,
  createCustomLiquidChainRecord,
} from './liquid/chains/createBuiltInLiquidChains'
import { createLiquidChainIdentifier } from './liquid/chains/createLiquidChainIdentifier'
import { liquidChainSettingsSchema } from './liquid/chains/LiquidChainRecord'
import { LIQUID_MAINNET_CHAIN_ID, LIQUID_TESTNET_CHAIN_ID } from './liquid/domain/LiquidChain'
import { createChainsService } from './service'

const lwk = await loadWalletNativeHost()

const CUSTOM_GENESIS = `${'ab'.repeat(16)}${'cd'.repeat(16)}`
const CUSTOM_CHAIN_ID = `bip122:${'ab'.repeat(16)}`
const MAINNET_GENESIS = `${LIQUID_MAINNET_CHAIN_ID.slice('bip122:'.length)}${'00'.repeat(16)}`
/** An 80-byte Bitcoin block header, and a longer Elements one (it carries its signature). */
const BITCOIN_HEADER = '00'.repeat(80)
const ELEMENTS_HEADER = '00'.repeat(79)

/**
 * A backend at a URL: its genesis block hash, or how it fails. An Esplora for Elements knows the
 * policy asset; one without asset data (Waterfalls) answers its genesis header instead.
 */
type Backend =
  | Error
  | Response
  | string
  | { genesis: string; knowsAssets: boolean; header?: string }

/** Backends by URL; a URL without an entry answers 404 to everything. */
function setup(backends: Record<string, Backend>) {
  const requested: { headers: HeadersInit | undefined; url: string }[] = []
  const fetch = (async (url: string, init?: RequestInit) => {
    requested.push({ headers: init?.headers, url })

    const [base, path = ''] = url.split(/(?=\/block-height\/|\/asset\/|\/block\/)/u)
    const backend = backends[base!]
    const found = (body: string) => new Response(body, { status: 200 })
    const missing = new Response('', { status: 404 })

    if (backend instanceof Error) throw backend
    if (backend instanceof Response) return backend
    if (backend === undefined) return missing

    const { genesis, header, knowsAssets } =
      typeof backend === 'string'
        ? { genesis: backend, header: undefined, knowsAssets: true }
        : backend

    if (path === '/block-height/0') return found(genesis)
    if (path.startsWith('/asset/')) return knowsAssets ? found('{}') : missing
    if (path === `/block/${genesis}/header` && header !== undefined) return found(header)

    return missing
  }) as typeof globalThis.fetch
  let state = createEmptyChainStoreState(0)
  const chainStore: SecureChainStore = {
    getUnlockedChainRecord: async chainId => state.chains[chainId] ?? null,
    getUnlockedChainStoreState: async () => state,
    removeUnlockedChainRecord: async chainId => {
      state = {
        ...state,
        chains: Object.fromEntries(Object.entries(state.chains).filter(([id]) => id !== chainId)),
      }

      return state
    },
    setUnlockedChainRecord: async chain => {
      state = { ...state, chains: { ...state.chains, [chain.id]: chain } }

      return state
    },
    setUnlockedSelection: async selection => {
      state = { ...state, ...selection }

      return state
    },
  }
  const events = createWalletEvents()
  const changed: unknown[] = []

  events.on('chainChanged', payload => changed.push(payload))

  const chains = createChainsService({
    chainStore,
    events,
    families: {
      bitcoin: {
        builtInChains: createBuiltInBitcoinChains(),
        chainSettingsSchema: bitcoinChainSettingsSchema,
        identifyChain: createBitcoinChainIdentifier({ http: { fetch } }),
      },
      liquid: {
        builtInChains: createBuiltInLiquidChains(),
        chainSettingsSchema: liquidChainSettingsSchema,
        identifyChain: createLiquidChainIdentifier({ http: { fetch }, lwk }),
      },
    },
  })
  const custom = (url: string, name = 'My node') => {
    const base = createCustomLiquidChainRecord(name)

    return {
      ...base,
      settings: { ...base.settings, backend: { headers: [{ name: 'x-key', value: 'k' }], url } },
    }
  }

  return { chains, changed, custom, requested, store: chainStore, stored: () => state.chains }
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
    expect(requested[0]).toEqual({
      headers: { 'x-key': 'k' },
      url: 'https://node.example/api/block-height/0',
    })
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

  test('refuses a Bitcoin backend as a Liquid network', async () => {
    const { chains, custom, stored } = setup({
      'https://bitcoin.example': {
        genesis: CUSTOM_GENESIS,
        header: BITCOIN_HEADER,
        knowsAssets: false,
      },
    })

    expect(
      await rejectionOf(chains.addChain({ chain: custom('https://bitcoin.example') })),
    ).toMatchObject({ chainId: CUSTOM_CHAIN_ID, code: 'wrong-family' })
    expect(stored()).toEqual({})
  })

  test('takes an Elements backend without asset data by its block header', async () => {
    const { chains, custom } = setup({
      'https://waterfalls.example': {
        genesis: CUSTOM_GENESIS,
        header: ELEMENTS_HEADER,
        knowsAssets: false,
      },
    })

    expect((await chains.addChain({ chain: custom('https://waterfalls.example') })).chainId).toBe(
      CUSTOM_CHAIN_ID,
    )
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

describe('the selected network', () => {
  test("is each family's first built-in network until one is picked", async () => {
    const { chains } = setup({})

    expect((await chains.getState()).selected).toEqual({
      bitcoin: BITCOIN_MAINNET_CHAIN_ID,
      liquid: LIQUID_MAINNET_CHAIN_ID,
    })
  })

  const MAIN = { bitcoin: BITCOIN_MAINNET_CHAIN_ID, liquid: LIQUID_MAINNET_CHAIN_ID }
  const TEST = { bitcoin: BITCOIN_SIGNET_CHAIN_ID, liquid: LIQUID_TESTNET_CHAIN_ID }

  test('moves every family between the main and the test networks together', async () => {
    const { chains, changed } = setup({})

    expect((await chains.setSelected({ chainId: LIQUID_TESTNET_CHAIN_ID })).selected).toEqual(TEST)
    expect((await chains.setSelected({ chainId: BITCOIN_MAINNET_CHAIN_ID })).selected).toEqual(MAIN)
    expect(changed).toEqual([
      { chainId: LIQUID_TESTNET_CHAIN_ID },
      { chainId: BITCOIN_MAINNET_CHAIN_ID },
    ])
  })

  test('comes back to the test network a family last had', async () => {
    const { chains, custom } = setup({ 'https://node.example': CUSTOM_GENESIS })
    const { chainId } = await chains.addChain({ chain: custom('https://node.example') })

    await chains.setSelected({ chainId })
    expect(await chains.setTestNetworks({ isTest: false })).toMatchObject({
      isTest: false,
      selected: MAIN,
    })
    expect(await chains.setTestNetworks({ isTest: true })).toMatchObject({
      isTest: true,
      selected: { ...TEST, liquid: chainId },
    })
  })

  test('puts a store that mixed real and test networks on the test ones', async () => {
    const { chains, store } = setup({})

    // As written before the families were switched together.
    await store.setUnlockedSelection({
      selectedChainIds: { liquid: LIQUID_TESTNET_CHAIN_ID },
      testChainIds: {},
    })
    expect((await chains.getState()).selected).toEqual(TEST)
  })

  test('stays on the test networks when the selected one is removed', async () => {
    const { chains, custom } = setup({ 'https://node.example': CUSTOM_GENESIS })
    const { chainId } = await chains.addChain({ chain: custom('https://node.example') })

    await chains.setSelected({ chainId })
    expect((await chains.removeChain({ chainId })).selected).toEqual(TEST)
  })
})
