import { describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'

import { CAIP25_METHODS } from './caip25'
import { LiquidAdapter, liquidTestnet } from './liquid'
import type { InjectedRequestArguments, InjectedWallet } from './types'

const SCOPE = liquidTestnet.caipNetworkId

/** Two injected extensions, each reporting its method policy under its own property. */
const FIRST_POLICY = 'first_methodPolicy'
const SECOND_POLICY = 'second_methodPolicy'
const FIRST_WALLET: InjectedWallet = {
  connector: { id: 'first', name: 'First Extension', rdns: 'com.example.first' },
  getProvider: () => undefined,
  methodPolicyProperty: FIRST_POLICY,
}
const SECOND_WALLET: InjectedWallet = {
  connector: { id: 'second', name: 'Second Extension', rdns: 'com.example.second' },
  getProvider: () => undefined,
  methodPolicyProperty: SECOND_POLICY,
}

/** A page provider that reports `policy` under `policyProperty` and records every invoked method. */
function fakeProvider(policyProperty: string, policy: Record<string, boolean>) {
  const calls: string[] = []
  const invoked: unknown[] = []
  const request = async ({ method, params }: InjectedRequestArguments): Promise<unknown> => {
    calls.push(method)

    if (method === CAIP25_METHODS.createSession) {
      return { sessionScopes: { [SCOPE]: { accounts: [`${SCOPE}:account`] } } }
    }

    if (method === CAIP25_METHODS.getSession) {
      return {
        scopedProperties: { [SCOPE]: { [policyProperty]: policy } },
        sessionScopes: {},
      }
    }

    invoked.push(params)

    return { balance: '150000000' }
  }

  return { provider: { request } as never, calls, invoked }
}

function adapterWith({
  first = fakeProvider(FIRST_POLICY, {}),
  second = fakeProvider(SECOND_POLICY, {}),
} = {}) {
  const wallet = (base: InjectedWallet, provider: unknown) => ({
    ...base,
    getProvider: () => provider as never,
  })
  const adapter = new LiquidAdapter({
    wallets: [wallet(FIRST_WALLET, first.provider), wallet(SECOND_WALLET, second.provider)],
  })

  return { adapter, first, second }
}

function connect(adapter: LiquidAdapter, wallet: InjectedWallet) {
  return adapter.connect({
    id: wallet.connector.id,
    type: 'INJECTED',
    chainId: liquidTestnet.id,
  })
}

function readBalance(adapter: LiquidAdapter) {
  return adapter.getBalance({
    address: 'account',
    caipNetwork: liquidTestnet,
    chainId: liquidTestnet.id,
  })
}

describe('AppKit calls with no Liquid meaning', () => {
  const { adapter } = adapterWith()

  for (const method of [
    'estimateGas',
    'sendTransaction',
    'writeContract',
    'writeSolanaTransaction',
    'grantPermissions',
    'revokePermissions',
  ] as const) {
    test(`${method} fails instead of faking success`, async () => {
      await assert.rejects((adapter[method] as () => Promise<unknown>)(), {
        message: new RegExp(`does not support AppKit's ${method}`),
      })
    })
  }
})

describe('amounts in base units', () => {
  const { adapter } = adapterWith()

  test('parse honours the decimals', () => {
    expect(adapter.parseUnits({ decimals: 8, value: '1.5' })).toBe(150_000_000n)
    expect(adapter.parseUnits({ decimals: 8, value: '0.00000001' })).toBe(1n)
    expect(adapter.parseUnits({ decimals: 0, value: '42' })).toBe(42n)
  })

  test('parse refuses what is not an amount at that precision', () => {
    for (const value of ['', '.', '1.2.3', '-1', '1e8', '0.000000001']) {
      expect(() => adapter.parseUnits({ decimals: 8, value })).toThrow()
    }
  })

  test('format honours the decimals', () => {
    expect(adapter.formatUnits({ decimals: 8, value: 150_000_000n })).toBe('1.5')
    expect(adapter.formatUnits({ decimals: 8, value: 1n })).toBe('0.00000001')
    expect(adapter.formatUnits({ decimals: 8, value: 0n })).toBe('0')
    expect(adapter.formatUnits({ decimals: 8, value: -250_000_000n })).toBe('-2.5')
  })
})

describe('connecting', () => {
  test('opens the session in the extension the user picked', async () => {
    const { adapter, first, second } = adapterWith()

    await connect(adapter, SECOND_WALLET)

    expect(second.calls).toContain(CAIP25_METHODS.createSession)
    expect(first.calls).toEqual([])
  })

  test('refuses a connector the adapter does not serve', async () => {
    const { adapter } = adapterWith()

    await assert.rejects(adapter.connect({ id: 'unknown', type: 'INJECTED' }), {
      message: 'Unsupported connector: unknown',
    })
  })
})

describe('the balance AppKit shows', () => {
  test("is the connected wallet's own when its session reads the balance without a prompt", async () => {
    const second = fakeProvider(SECOND_POLICY, { getBalance: true })
    const { adapter } = adapterWith({ second })

    await connect(adapter, SECOND_WALLET)

    expect(await readBalance(adapter)).toEqual({ balance: '1.5', symbol: 'tL-BTC' })
    expect(second.invoked).toEqual([{ request: { method: 'getBalance' }, scope: SCOPE }])
  })

  test('is never read when reading would open a prompt', async () => {
    const first = fakeProvider(FIRST_POLICY, { getBalance: false })
    const { adapter } = adapterWith({ first })

    await connect(adapter, FIRST_WALLET)

    expect(await readBalance(adapter)).toEqual({ balance: '0', symbol: 'tL-BTC' })
    expect(first.invoked).toEqual([])
  })

  test("ignores a policy reported under another wallet's property", async () => {
    const second = fakeProvider(FIRST_POLICY, { getBalance: true })
    const { adapter } = adapterWith({ second })

    await connect(adapter, SECOND_WALLET)

    expect(await readBalance(adapter)).toEqual({ balance: '0', symbol: 'tL-BTC' })
    expect(second.invoked).toEqual([])
  })
})
