import { describe, expect, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainRecord } from '../chains/ChainRecord'
import type {
  LightningAsset,
  LightningBalances,
  LightningChannel,
  LightningScope,
  LightningStatus,
} from '../lightning/contract'
import { createPortfolioService } from '../portfolio/createPortfolioService'
import { createWalletEvents } from '../shared/createWalletEvents'
import { createManualClock } from '../testing/memoryPorts'
import type { SecureVaultStorage } from '../vault/types'
import type { PortfolioAsset, PortfolioData } from '../wallet/types'
import type { AccountHoldings, Holding } from './contract'
import { createHoldingsService } from './createHoldingsService'
import { createHoldingsReadStore, HOLDINGS_STORAGE_PREFIX } from './holdingsReadStore'
import { createLightningHoldingsSource } from './sources/createLightningHoldingsSource'
import { createOnchainHoldingsSource } from './sources/createOnchainHoldingsSource'

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}

const ACCOUNT = 'account-group:one' as AccountGroupId
const LIQUID = 'liquid:test'
const BITCOIN = 'bip122:test'
const liquidAsset = (digit: string) => `${LIQUID}/elip144:${digit.repeat(64)}`
const LBTC = liquidAsset('1')
const USDT = liquidAsset('2')
const NODE_ONLY = liquidAsset('3')
const UNLISTED = liquidAsset('4')
const NODE_EMPTY = liquidAsset('5')
const BTC = `${BITCOIN}/slip44:0`
const ITEM = `${HOLDINGS_STORAGE_PREFIX}${ACCOUNT}`
const START = createManualClock().now()

const CHAINS = [
  { family: 'liquid', id: LIQUID, name: 'Liquid', settings: {} },
  { family: 'bitcoin', id: BITCOIN, name: 'Bitcoin', settings: {} },
] as unknown as ChainRecord[]

const walletAsset = (
  assetId: string,
  symbol: string,
  amount: string,
  isNative = false,
): PortfolioAsset => {
  const asset = { amount, assetId, decimals: 8, isNative, name: symbol, symbol }

  return assetId.startsWith(LIQUID)
    ? {
        ...asset,
        details: { isNative, issuerDomain: null, verified: isNative },
        family: 'liquid',
      }
    : { ...asset, details: {}, family: 'bitcoin' }
}

const PORTFOLIOS: Record<string, PortfolioData> = {
  [BITCOIN]: { assets: [walletAsset(BTC, 'BTC', '500', true)] },
  [LIQUID]: { assets: [walletAsset(LBTC, 'L-BTC', '1000', true), walletAsset(USDT, 'USDt', '0')] },
}

const providerAsset = (assetId: string, symbol: string, precision: number): LightningAsset => ({
  assetId,
  isNative: assetId === LBTC,
  name: `${symbol} by the provider`,
  precision,
  price: null,
  providerAssetId: symbol,
  symbol,
})

const balance = (
  assetId: string,
  { inChannels = '0', moving = '0', onNode = '0' } = {},
): LightningBalances['assets'][number] => ({
  assetId,
  canReceive: '0',
  canSend: '0',
  inChannels,
  moving,
  onNode,
  onNodeConfirmed: onNode,
})

const channel = (assetId: string, state: LightningChannel['state']) =>
  ({ assetId, state }) as LightningChannel

const ON: LightningStatus = { assets: [], custody: 'service', readiness: 'ready', state: 'on' }

/** The node on Liquid, as each test sets it; Lightning is enabled on Liquid only. */
function createNode() {
  const node = {
    assets: [
      providerAsset(LBTC, 'LBTC-provider', 8),
      providerAsset(USDT, 'USDT-provider', 8),
      providerAsset(NODE_ONLY, 'NODE', 2),
      providerAsset(NODE_EMPTY, 'EMPTY', 2),
    ],
    balances: {
      // The node lists the native asset last; holdings show it first.
      assets: [
        balance(USDT),
        balance(NODE_ONLY, { onNode: '5000' }),
        balance(NODE_EMPTY),
        balance(UNLISTED, { inChannels: '7000' }),
        balance(LBTC, { inChannels: '2000000', moving: '500000', onNode: '1000000' }),
      ],
      feeBalance: '0',
    } as LightningBalances,
    channels: [channel(LBTC, 'normal'), channel(NODE_ONLY, 'closed')],
    enabledChains: new Set([LIQUID]),
    nodeId: 'node-1',
    status: (async () => ON) as (scope: LightningScope) => Promise<LightningStatus>,
    statusReads: 0,
  }

  return node
}

/**
 * The vault's items in plain text over `items`, which outlive a `setup` as the vault outlives the
 * process; rejects while locked.
 */
function vaultStorageOver(items: Map<string, string>, isUnlocked: () => boolean) {
  const storage: SecureVaultStorage = {
    deleteItem: async key => {
      items.delete(key)
    },
    getItem: async key => items.get(key) ?? null,
    setItem: async (key, value) => {
      items.set(key, value)
    },
    updateItem: async (key, update) => {
      const value = update(items.get(key) ?? null)

      items.set(key, value)

      return value
    },
  }

  return () => {
    if (!isUnlocked()) throw new Error('locked')

    return storage
  }
}

const defaultScan = async (chainId: string): Promise<PortfolioData> => {
  const data = PORTFOLIOS[chainId]

  if (!data) throw new Error('unknown chain')

  return data
}

/** A process of the wallet over the vault's `items`, unlocked. */
function setup(node = createNode(), items = new Map<string, string>(), scan = defaultScan) {
  const clock = createManualClock()
  const events = createWalletEvents()
  const lockListeners = new Set<() => void>()
  const session = { accountGroups: new Set<string>([ACCOUNT]), unlocked: true }
  const lastReads = createHoldingsReadStore({
    hasAccountGroup: accountGroupId =>
      session.unlocked && session.accountGroups.has(accountGroupId),
    isUnlocked: () => session.unlocked,
    logger: silent,
    storage: vaultStorageOver(items, () => session.unlocked),
  })
  const portfolio = createPortfolioService({
    clock,
    logger: silent,
    resolveScan: async scope => () => scan(scope.chainId),
    store: lastReads.onchain,
  })
  const holdings = createHoldingsService({
    events,
    isUnlocked: () => session.unlocked,
    logger: silent,
    onLocked: listener => {
      lockListeners.add(listener)

      return () => lockListeners.delete(listener)
    },
    selectedChains: async () => CHAINS,
    sources: {
      lightning: createLightningHoldingsSource({
        clock,
        enabledChain: async ({ chainId }) =>
          node.enabledChains.has(chainId) ? { nativeAssetId: LBTC, nodeId: node.nodeId } : null,
        events,
        lastReads: lastReads.lightning,
        lightning: {
          advanced: { channels: async () => ({ closed: [], open: node.channels }) },
          assets: async () => node.assets,
          balances: async () => node.balances,
          status: scope => {
            node.statusReads += 1

            return node.status(scope)
          },
        },
        logger: silent,
      }),
      onchain: createOnchainHoldingsSource({ portfolio }),
    },
  })
  const changes: string[] = []
  const waiters: { count: number; resolve: () => void }[] = []

  events.on('holdingsChanged', ({ accountGroupId }) => {
    changes.push(accountGroupId ?? '')

    for (const waiter of waiters) if (changes.length >= waiter.count) waiter.resolve()
  })

  return {
    changes,
    /** Resolves once `count` changes were announced since the start. */
    announced: (count: number) => {
      const { promise, resolve } = Promise.withResolvers<void>()

      if (changes.length >= count) resolve()
      else waiters.push({ count, resolve })

      return promise
    },
    clock,
    events,
    holdings,
    lastReads,
    lock: () => {
      session.unlocked = false

      for (const listener of lockListeners) listener()
    },
    node,
    /** As the accounts service does: out of the account model first, then purged. */
    removeAccount: async (accountGroupId: AccountGroupId) => {
      session.accountGroups.delete(accountGroupId)
      holdings.purgeAccount(accountGroupId)
      await portfolio.purgeAccount(accountGroupId)
    },
    session,
  }
}

/** Lets every read and write in flight land. */
const settle = () => {
  const { promise, resolve } = Promise.withResolvers<void>()

  setImmediate(resolve)

  return promise
}

/** The kept reads of the account on `chainId`, as the vault holds them. */
const keptOn = (items: Map<string, string>, chainId: string) => {
  const item = items.get(ITEM)

  if (item === undefined) return undefined

  const record: { chains: Record<string, { lightning?: unknown; onchain?: unknown }> } =
    JSON.parse(item)

  return record.chains[chainId]
}

const holdingOf = (holdings: AccountHoldings, assetId: string): Holding | undefined =>
  holdings.assets?.find(holding => holding.assetId === assetId)

describe('holdings', () => {
  test('count what a network held at its last read, without reading it again', async () => {
    const { holdings, lastReads, node } = setup()

    expect(await lastReads.countHeld({ accountGroupId: ACCOUNT, chainId: LIQUID })).toBe(0)

    await holdings.refresh(ACCOUNT)
    await settle()

    const { statusReads } = node

    // The wallet's L-BTC, and two assets only the node has; empty ones do not count.
    expect(await lastReads.countHeld({ accountGroupId: ACCOUNT, chainId: LIQUID })).toBe(3)
    expect(await lastReads.countHeld({ accountGroupId: ACCOUNT, chainId: BITCOIN })).toBe(1)
    expect(node.statusReads).toBe(statusReads)
  })

  test('list each chain’s wallet assets, native first, then assets only the node holds', async () => {
    const holdings = await setup().holdings.refresh(ACCOUNT)

    expect(holdings.chains.map(chain => chain.chainId)).toEqual([LIQUID, BITCOIN])
    expect(holdings.assets?.map(holding => holding.assetId)).toEqual([
      LBTC,
      USDT,
      NODE_ONLY,
      UNLISTED,
      BTC,
    ])
    expect(holdingOf(holdings, LBTC)?.total).toBe('4500')
    expect(holdingOf(holdings, LBTC)?.positions.map(position => position.source)).toEqual([
      'onchain',
      'lightning',
    ])
  })

  test('show an asset only the node holds once it holds some of it', async () => {
    const holdings = await setup().holdings.refresh(ACCOUNT)

    expect(holdingOf(holdings, NODE_EMPTY)).toBeUndefined()
    expect(holdingOf(holdings, NODE_ONLY)?.total).toBe('5')
  })

  test('describe an asset by the wallet, else by the provider, else by its shortened id', async () => {
    const holdings = await setup().holdings.refresh(ACCOUNT)

    expect(holdingOf(holdings, LBTC)).toMatchObject({
      decimals: 8,
      isNative: true,
      symbol: 'L-BTC',
    })
    expect(holdingOf(holdings, NODE_ONLY)).toMatchObject({
      decimals: 2,
      isNative: false,
      name: 'NODE by the provider',
      symbol: 'NODE',
    })
    expect(holdingOf(holdings, UNLISTED)).toMatchObject({
      decimals: 0,
      isNative: false,
      symbol: '444444…44444',
    })
  })

  test('offer the moves each position allows', async () => {
    const holdings = await setup().holdings.refresh(ACCOUNT)

    // Wallet funds and a Lightning part: top-up; node funds: withdraw.
    expect(holdingOf(holdings, LBTC)?.actions).toEqual(['send', 'receive', 'topUp', 'withdraw'])
    // Nothing in the wallet and nothing on the node.
    expect(holdingOf(holdings, USDT)?.actions).toEqual(['send', 'receive'])
    // On the node only.
    expect(holdingOf(holdings, NODE_ONLY)?.actions).toEqual(['send', 'receive', 'withdraw'])
    // Only in channels.
    expect(holdingOf(holdings, UNLISTED)?.actions).toEqual(['send', 'receive'])
    // No Lightning on the chain.
    expect(holdingOf(holdings, BTC)?.actions).toEqual(['send', 'receive'])
  })

  test('show on-chain funds while the node is still being read', async () => {
    const node = createNode()
    const status = Promise.withResolvers<LightningStatus>()

    node.status = () => status.promise

    const context = setup(node)

    expect((await context.holdings.get(ACCOUNT)).assets).toBeNull()
    // Both chains' on-chain syncs.
    await context.announced(2)

    const loading = await context.holdings.get(ACCOUNT)

    expect(loading.chains[0]?.sources).toMatchObject({
      lightning: { state: 'loading' },
      onchain: { state: 'ready' },
    })
    expect(holdingOf(loading, LBTC)).toMatchObject({ pending: ['lightning'], total: '1000' })
    expect(holdingOf(loading, NODE_ONLY)).toBeUndefined()

    status.resolve(ON)
    await context.announced(3)

    const ready = await context.holdings.get(ACCOUNT)

    expect(holdingOf(ready, LBTC)).toMatchObject({ pending: [], total: '4500' })
  })

  test('leave Lightning loading while the node does not run', async () => {
    const node = createNode()

    node.status = async () => ({ custody: 'service', state: 'asleep' })

    const holdings = await setup(node).holdings.refresh(ACCOUNT)

    expect(holdings.chains[0]?.sources.lightning).toEqual({ state: 'loading' })
    expect(holdingOf(holdings, LBTC)?.positions).toHaveLength(1)
  })

  test('report a failed node as the Lightning source’s error', async () => {
    const node = createNode()

    node.status = async () => ({ code: 'unreachable', state: 'failed' })

    const holdings = await setup(node).holdings.refresh(ACCOUNT)

    expect(holdings.chains[0]?.sources.lightning).toEqual({ error: 'unreachable', state: 'error' })
    expect(holdingOf(holdings, LBTC)).toMatchObject({
      actions: ['send', 'receive'],
      failed: ['lightning'],
      pending: [],
      total: '1000',
    })
  })

  test('keep the last Lightning amounts while the node is failed', async () => {
    const context = setup()

    await context.holdings.refresh(ACCOUNT)
    context.node.status = async () => ({ code: 'unreachable', state: 'failed' })

    const holdings = await context.holdings.refresh(ACCOUNT)

    expect(holdings.chains[0]?.sources.lightning).toMatchObject({
      error: 'unreachable',
      state: 'ready',
    })
    expect(holdingOf(holdings, LBTC)).toMatchObject({ failed: [], total: '4500' })
    // Held by the node only: it would be gone from the wallet altogether.
    expect(holdingOf(holdings, NODE_ONLY)?.total).toBe('5')
  })

  test('keep the last Lightning read when a refresh fails', async () => {
    const context = setup()

    await context.holdings.refresh(ACCOUNT)
    context.node.status = async () => {
      throw new Error('socket closed')
    }

    const holdings = await context.holdings.refresh(ACCOUNT)

    expect(holdings.chains[0]?.sources.lightning?.state).toBe('ready')
    expect(holdingOf(holdings, LBTC)?.total).toBe('4500')
  })

  test('report a first Lightning read that failed as an error', async () => {
    const node = createNode()

    node.status = async () => {
      throw new Error('socket closed')
    }

    const holdings = await setup(node).holdings.refresh(ACCOUNT)

    expect(holdings.chains[0]?.sources.lightning).toEqual({
      error: 'socket closed',
      state: 'error',
    })
  })

  test('leave Lightning out on a chain where the account did not enable it', async () => {
    const holdings = await setup().holdings.refresh(ACCOUNT)

    expect(holdings.chains[1]?.sources).toMatchObject({
      lightning: null,
      onchain: { state: 'ready' },
    })
    expect(holdingOf(holdings, BTC)).toMatchObject({ failed: [], pending: [], total: '500' })
  })

  test('announce each landed read, a selection change and a Lightning change', async () => {
    const context = setup()

    await context.holdings.get(ACCOUNT)
    // Both chains' on-chain syncs and the Liquid node's read.
    await context.announced(3)
    expect(context.changes).toEqual([ACCOUNT, ACCOUNT, ACCOUNT])

    context.events.emit('chainChanged')
    expect(context.changes).toHaveLength(4)

    const reads = context.node.statusReads

    context.events.emit('lightningChanged', { accountGroupId: ACCOUNT, chainId: LIQUID })
    expect(context.changes).toHaveLength(5)

    // The change made the node's read stale.
    await context.holdings.get(ACCOUNT)
    expect(context.node.statusReads).toBe(reads + 1)
  })

  test('re-read the node only once its read turned stale, unless refreshed', async () => {
    const context = setup()

    await context.holdings.refresh(ACCOUNT)

    const reads = context.node.statusReads

    context.clock.advance(10_000)
    await context.holdings.get(ACCOUNT)
    expect(context.node.statusReads).toBe(reads)

    await context.holdings.refresh(ACCOUNT)
    expect(context.node.statusReads).toBe(reads + 1)

    context.clock.advance(30_000)
    await context.holdings.get(ACCOUNT)
    expect(context.node.statusReads).toBe(reads + 2)
  })

  test('forget Lightning reads on lock, announce nothing landing while locked, show the kept read after the unlock', async () => {
    const node = createNode()
    const context = setup(node)

    await context.holdings.refresh(ACCOUNT)

    const status = Promise.withResolvers<LightningStatus>()

    node.status = () => status.promise
    context.clock.advance(30_000)
    // Starts the stale node's read, which stays in flight through the lock.
    await context.holdings.get(ACCOUNT)

    const announced = context.changes.length

    context.lock()
    status.resolve(ON)
    // The read lands within microtasks and, dropped, announces nothing a test could await.
    await settle()
    context.events.emit('lightningChanged', { accountGroupId: ACCOUNT, chainId: LIQUID })
    expect(context.changes).toHaveLength(announced)

    context.session.unlocked = true

    const holdings = await context.holdings.get(ACCOUNT)

    // The read landing while locked was dropped: the one kept before the lock shows.
    expect(holdings.chains[0]?.sources.lightning).toEqual({
      error: null,
      isRefreshing: true,
      state: 'ready',
      syncedAt: START,
    })
  })
})

describe('kept holdings', () => {
  /** A first process reads everything once; the vault keeps its reads. */
  async function keptItems() {
    const items = new Map<string, string>()

    await setup(createNode(), items).holdings.refresh(ACCOUNT)
    await settle()

    return items
  }

  test('show at once after the unlock, refreshing; the fresh read replaces and is kept', async () => {
    const items = await keptItems()
    const node = createNode()
    const status = Promise.withResolvers<LightningStatus>()
    const scans = Promise.withResolvers<void>()

    node.status = () => status.promise
    node.balances = {
      assets: [balance(LBTC, { inChannels: '9000000' })],
      feeBalance: '0',
    } as LightningBalances

    const context = setup(node, items, async chainId => {
      await scans.promise

      return chainId === LIQUID
        ? { assets: [walletAsset(LBTC, 'L-BTC', '2000', true)] }
        : defaultScan(chainId)
    })

    context.clock.advance(60_000)

    const kept = await context.holdings.get(ACCOUNT)
    const refreshing = {
      error: null,
      isRefreshing: true,
      state: 'ready',
      syncedAt: START,
    } as const

    expect(kept.chains.map(chain => chain.sources)).toEqual([
      { lightning: refreshing, onchain: refreshing },
      { lightning: null, onchain: refreshing },
    ])
    expect(kept.assets?.map(holding => holding.assetId)).toEqual([
      LBTC,
      USDT,
      NODE_ONLY,
      UNLISTED,
      BTC,
    ])
    expect(holdingOf(kept, LBTC)?.total).toBe('4500')

    scans.resolve()
    status.resolve(ON)
    // Both chains' on-chain syncs and the node's read.
    await context.announced(3)
    await settle()

    const fresh = await context.holdings.get(ACCOUNT)
    const ready = {
      error: null,
      isRefreshing: false,
      state: 'ready',
      syncedAt: START + 60_000,
    } as const

    expect(fresh.chains[0]?.sources).toEqual({ lightning: ready, onchain: ready })
    expect(fresh.assets?.map(holding => holding.assetId)).toEqual([LBTC, BTC])
    expect(holdingOf(fresh, LBTC)?.total).toBe('11000')
    expect(keptOn(items, LIQUID)).toMatchObject({
      lightning: { nodeId: 'node-1', syncedAt: START + 60_000 },
      onchain: { data: { assets: [{ amount: '2000' }] }, syncedAt: START + 60_000 },
    })
  })

  test('keep showing the kept read when the fresh one fails, and say that it failed', async () => {
    const items = await keptItems()
    const node = createNode()

    node.status = async () => {
      throw new Error('socket closed')
    }

    const context = setup(node, items, async () => {
      throw new Error('unreachable')
    })

    await context.holdings.get(ACCOUNT)
    await context.announced(3)

    const holdings = await context.holdings.get(ACCOUNT)
    const kept = {
      error: expect.any(String) as string,
      isRefreshing: false,
      state: 'ready' as const,
      syncedAt: START,
    }

    expect(holdings.chains.map(chain => chain.sources)).toEqual([
      { lightning: kept, onchain: kept },
      { lightning: null, onchain: kept },
    ])
    expect(holdingOf(holdings, LBTC)?.total).toBe('4500')
  })

  test.each([
    ['not JSON', 'not json'],
    ['another version', JSON.stringify({ chains: {}, version: 2 })],
  ])('ignore an item that is %s and replace it', async (_, item) => {
    const items = new Map([[ITEM, item]])
    const context = setup(createNode(), items)
    const node = Promise.withResolvers<LightningStatus>()

    context.node.status = () => node.promise

    const holdings = await context.holdings.get(ACCOUNT)

    expect(holdings.chains[0]?.sources).toEqual({
      lightning: { state: 'loading' },
      onchain: { state: 'loading' },
    })

    node.resolve(ON)
    await context.announced(3)
    await settle()

    expect(keptOn(items, LIQUID)).toMatchObject({
      lightning: { syncedAt: START },
      onchain: { syncedAt: START },
    })
  })

  test('forget the kept reads of a removed account group', async () => {
    const items = await keptItems()
    const context = setup(createNode(), items)

    await context.removeAccount(ACCOUNT)

    expect(items.has(ITEM)).toBe(false)
  })

  test('write nothing back for reads landing after the account group was removed', async () => {
    const items = await keptItems()
    const node = createNode()
    const status = Promise.withResolvers<LightningStatus>()
    const scans = Promise.withResolvers<void>()

    node.status = () => status.promise

    const context = setup(node, items, async chainId => {
      await scans.promise

      return defaultScan(chainId)
    })

    // Starts both chains' syncs and the node's read, all in flight through the removal.
    await context.holdings.get(ACCOUNT)
    await context.removeAccount(ACCOUNT)
    scans.resolve()
    status.resolve(ON)
    await settle()

    expect(items.has(ITEM)).toBe(false)
  })

  test('drop the kept Lightning read once Lightning is off there or its node is new', async () => {
    const items = await keptItems()
    const recreated = createNode()
    const status = Promise.withResolvers<LightningStatus>()

    recreated.nodeId = 'node-2'
    recreated.status = () => status.promise

    const holdings = await setup(recreated, items).holdings.get(ACCOUNT)

    expect(holdings.chains[0]?.sources.lightning).toEqual({ state: 'loading' })

    const disabled = createNode()

    disabled.enabledChains.clear()

    const withoutLightning = await setup(disabled, items).holdings.get(ACCOUNT)

    expect(withoutLightning.chains[0]?.sources.lightning).toBeNull()
    await settle()
    expect(keptOn(items, LIQUID)).toMatchObject({ onchain: { syncedAt: START } })
    expect(keptOn(items, LIQUID)?.lightning).toBeUndefined()
  })

  test('write nothing while locked', async () => {
    const items = new Map<string, string>()
    const node = createNode()
    const status = Promise.withResolvers<LightningStatus>()
    const scans = Promise.withResolvers<void>()

    node.status = () => status.promise

    const context = setup(node, items, async chainId => {
      await scans.promise

      return defaultScan(chainId)
    })

    await context.holdings.get(ACCOUNT)
    context.lock()
    scans.resolve()
    status.resolve(ON)
    await settle()

    expect(items.size).toBe(0)
  })
})
