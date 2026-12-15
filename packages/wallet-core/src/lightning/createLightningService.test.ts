import { describe, expect, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import type { ChainRecord } from '../chains/ChainRecord'
import type { WalletEventName, WalletEventPayload } from '../ports'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../testing/memoryPorts'
import { rejectionOf } from '../testing/rejection'
import { createSecureVault } from '../vault/createSecureVault'
import type {
  LightningScope,
  PayableRequest,
  PayInput,
  PaymentResult,
  ProviderChannel,
} from './contract'
import { createLightningService } from './createLightningService'
import { isLightningError, isLightningOutcomeUnknown, LightningError } from './errors'
import {
  createLightningNodeRecords,
  createLightningNodesStore,
  type LightningNodeRecords,
} from './nodeRecords'
import {
  createFakeLightning,
  FakeBroadcastFailure,
  FAKE_ISSUED_RAW_ASSET_ID,
  FAKE_NATIVE_RAW_ASSET_ID,
  fakeWrapped,
} from './testing/createFakeLightning'

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}

const CHAIN: ChainRecord = {
  chainGroupId: 'liquid',
  id: 'liquid:regtest',
  name: 'Regtest',
  settings: {},
}
const UNSERVED_CHAIN: ChainRecord = {
  chainGroupId: 'liquid',
  id: 'liquid:mainnet',
  name: 'Liquid',
  settings: {},
}
const SCOPE: LightningScope = { accountGroupId: 'account-group:1', chainId: CHAIN.id }
const MNEMONIC = 'mnemonic(account-group:1)'

async function setup({ isTestNetwork = true }: { isTestNetwork?: boolean } = {}) {
  const fake = createFakeLightning()
  const vault = createSecureVault({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    kv: createMemoryKeyValueStore(),
    secureKeys: createMemorySecureKeyStore(),
  })

  await vault.create()

  const stored = createLightningNodeRecords(createLightningNodesStore(vault.storage))
  const records: LightningNodeRecords = {
    ...stored,
    async put(record) {
      fake.calls.push('put')

      return stored.put(record)
    },
  }
  const lockListeners = new Set<() => void>()
  const emitted: { event: WalletEventName; payload?: WalletEventPayload }[] = []
  const clock = createManualClock()
  const { purgeAccount, service } = createLightningService({
    chainGroups: [
      { id: 'liquid', lightning: fake.capability({ chainIds: [CHAIN.id], isTestNetwork }) },
    ],
    clock,
    crypto: bunCryptoPort,
    events: {
      emit: (event, payload) => {
        emitted.push({ event, payload })
      },
      on: () => () => {},
    },
    listChains: async () => [CHAIN, UNSERVED_CHAIN],
    logger: silent,
    onLocked: listener => {
      lockListeners.add(listener)

      return () => lockListeners.delete(listener)
    },
    records,
  })

  return {
    clock,
    emitted,
    fake,
    lock: () => {
      for (const listener of lockListeners) listener()
    },
    node: () => fake.nodeOf(MNEMONIC)!,
    purgeAccount,
    records: stored,
    service,
  }
}

/** Enables Lightning and lets the node come up. */
async function setupRunning(options?: { isTestNetwork?: boolean }) {
  const context = await setup(options)

  await context.service.enable(SCOPE)
  context.node().phase = 'running'
  await context.service.status(SCOPE, 'active')
  context.fake.calls.length = 0

  return context
}

const bolt11 = (paymentHash: string, amount: string | null = '1000'): PayableRequest => ({
  amount,
  description: null,
  expiresAt: null,
  kind: 'bolt11',
  payee: '02payee',
  paymentHash,
  request: `lnfake1${paymentHash}`,
})

const HASH = 'ab'.repeat(32)

const bolt12 = (request: string, amount: string | null): PayableRequest => ({
  amount,
  description: 'fake offer',
  issuer: 'fake issuer',
  kind: 'bolt12',
  request,
  what: request.startsWith('lno1') ? 'offer' : 'invoice',
})

const channel = (
  fields: Partial<ProviderChannel> & Pick<ProviderChannel, 'id'>,
): ProviderChannel => ({
  feeBase: null,
  feePpm: null,
  fundingTxid: null,
  isPrivate: null,
  opener: 'local',
  ourReserve: null,
  ours: '0',
  peerConnected: true,
  peerId: '02swap',
  providerAssetId: 'lbtc',
  providerState: 'CHANNELD_NORMAL',
  receivable: '0',
  shortChannelId: null,
  spendable: '0',
  state: 'normal',
  total: null,
  ...fields,
})

describe('enable', () => {
  test('stores the record before anything connects to the node, then tells the app', async () => {
    const { emitted, fake, service } = await setup()

    const enabled = await service.enable(SCOPE)

    expect(fake.calls.indexOf('put')).toBeGreaterThanOrEqual(0)
    expect(fake.calls.indexOf('put')).toBeLessThan(fake.calls.indexOf('connect'))
    expect(enabled.status).toEqual({ since: expect.any(Number), state: 'starting' })
    expect(emitted).toContainEqual({
      event: 'lightningChanged',
      payload: { accountGroupId: SCOPE.accountGroupId, chainId: SCOPE.chainId },
    })
  })

  test('a client failure surfaces its code and stores nothing', async () => {
    const { fake, service } = await setup()

    fake.failNext('recover', new LightningError('service-full', 'Full.'))

    expect(isLightningError(await rejectionOf(service.enable(SCOPE)), 'service-full')).toBe(true)
    expect(await service.status(SCOPE, 'passive')).toEqual({ state: 'off' })
  })
})

describe('status', () => {
  test('availability and status follow the chain and the stored record', async () => {
    const { service } = await setup()
    const unserved = { ...SCOPE, chainId: UNSERVED_CHAIN.id }

    expect(await service.availability(SCOPE)).toEqual({ available: true, isTestNetwork: true })
    expect(await service.availability(unserved)).toEqual({
      available: false,
      reason: 'no-service-for-chain',
    })
    expect(await service.status(SCOPE, 'active')).toEqual({ state: 'off' })
    expect(isLightningError(await rejectionOf(service.enable(unserved)), 'not-available')).toBe(
      true,
    )
  })

  test('a passive read never connects nor asks for the live phase', async () => {
    const { fake, node, service } = await setupRunning()

    service.suspend()
    fake.calls.length = 0
    node().phase = 'stopped'

    expect(await service.status(SCOPE, 'passive')).toEqual({ state: 'asleep' })

    node().phase = 'running'

    expect(await service.status(SCOPE, 'passive')).toEqual({
      assets: [],
      custody: 'service',
      readiness: null,
      state: 'on',
    })
    expect(fake.calls).toEqual(['summary', 'summary'])
  })

  test('a starting node is "starting" until seen running, then "waking" when it starts again', async () => {
    const { clock, node, records, service } = await setup()

    await service.enable(SCOPE)
    const since = clock.now()

    clock.advance(1_500)
    expect(await service.status(SCOPE, 'active')).toEqual({ since, state: 'starting' })

    node().phase = 'running'
    expect(await service.status(SCOPE, 'active')).toMatchObject({
      readiness: 'needs-funds',
      state: 'on',
    })
    expect((await records.current(SCOPE))?.lnNodeId).toBe(node().lnNodeId)

    // Scaled to zero; an active read wakes it.
    node().phase = 'stopped'
    clock.advance(10_000)
    expect(await service.status(SCOPE, 'active')).toEqual({ since: clock.now(), state: 'waking' })
    expect(node().phase).toBe('starting')
  })

  test('only a failed node can be created anew; the record then names the new node', async () => {
    const { node, records, service } = await setupRunning()
    const before = await records.current(SCOPE)

    expect(isLightningError(await rejectionOf(service.recreateNode(SCOPE)), 'invalid-state')).toBe(
      true,
    )

    node().phase = 'deleting'
    expect(await service.status(SCOPE, 'active')).toEqual({
      code: 'node-deleting',
      state: 'failed',
    })
    expect(isLightningError(await rejectionOf(service.recreateNode(SCOPE)), 'invalid-state')).toBe(
      true,
    )

    node().phase = 'failed'
    expect(await service.status(SCOPE, 'active')).toEqual({ code: 'node-failed', state: 'failed' })

    // The new node was never seen running.
    expect(await service.recreateNode(SCOPE)).toMatchObject({ state: 'starting' })

    const after = await records.current(SCOPE)

    expect(after?.providerNodeId).not.toBe(before?.providerNodeId)
    expect(after?.lnNodeId).toBeNull()
  })

  test('a re-create that failed after deleting the node can be done again', async () => {
    const { fake, node, service } = await setupRunning()

    node().phase = 'failed'
    fake.failNext('register:""', new LightningError('service-full', 'No room.'))
    expect(isLightningError(await rejectionOf(service.recreateNode(SCOPE)), 'service-full')).toBe(
      true,
    )
    expect(fake.nodeCount()).toBe(0)

    expect(await service.status(SCOPE, 'passive')).toEqual({ code: 'node-failed', state: 'failed' })
    expect(await service.status(SCOPE, 'active')).toEqual({ code: 'node-failed', state: 'failed' })
    expect(await service.recreateNode(SCOPE)).toMatchObject({ state: 'starting' })
    expect(fake.nodeCount()).toBe(1)
  })

  test('a node on another network than the chain is failed: wrong-network', async () => {
    const { node, service } = await setupRunning()

    node().network = 'liquid-testnet'

    expect(await service.status(SCOPE, 'active')).toEqual({
      code: 'wrong-network',
      state: 'failed',
    })
  })

  test('credentials the client could not renew are a failed status', async () => {
    const { fake, service } = await setupRunning()

    fake.failNext('phase', new LightningError('credentials', 'Rejected.'))
    expect(await service.status(SCOPE, 'active')).toEqual({ code: 'credentials', state: 'failed' })
    fake.failNext('summary', new LightningError('credentials', 'Rejected.'))
    expect(await service.status(SCOPE, 'passive')).toEqual({ code: 'credentials', state: 'failed' })
  })

  test('readiness and balances come from channels by normalised state and on-chain funds', async () => {
    const { node, service } = await setupRunning()
    const SETTLED_ASSET = 'cc'.repeat(32)

    node().funds = {
      feeBalance: '3000000',
      outputs: [
        { amount: '5000', confirmed: true, providerAssetId: 'lbtc', reserved: false },
        // Being spent: on the node, but not confirmed and free.
        { amount: '2000', confirmed: true, providerAssetId: 'lbtc', reserved: true },
        {
          amount: '7000',
          confirmed: false,
          providerAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          reserved: false,
        },
        // Confirmed and left on the node: on the node, but not "arriving".
        { amount: '9000', confirmed: true, providerAssetId: SETTLED_ASSET, reserved: false },
      ],
    }
    node().channels = [
      channel({
        id: 'c1',
        ours: '100',
        providerState: 'CHANNELD_NORMAL',
        receivable: '900',
        spendable: '90',
        state: 'normal',
      }),
      channel({ id: 'c2', ours: '40', providerState: 'ONCHAIN', state: 'closing' }),
      channel({ id: 'c3', ours: '999', providerState: 'CLOSED', state: 'closed' }),
    ]

    expect(await service.balances(SCOPE)).toEqual({
      assets: [
        {
          canReceive: '900',
          canSend: '90',
          inChannels: '100',
          moving: '40',
          rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
          onNode: '7000',
          onNodeConfirmed: '5000',
        },
        {
          canReceive: '0',
          canSend: '0',
          inChannels: '0',
          moving: '0',
          rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          onNode: '7000',
          onNodeConfirmed: '0',
        },
        {
          canReceive: '0',
          canSend: '0',
          inChannels: '0',
          moving: '0',
          rawAssetId: SETTLED_ASSET,
          onNode: '9000',
          onNodeConfirmed: '9000',
        },
      ],
      feeBalance: '3000000',
    })
    expect(await service.status(SCOPE, 'active')).toEqual({
      assets: [
        {
          canReceive: '900',
          canSend: '90',
          rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
          readiness: 'ready',
        },
        {
          canReceive: '0',
          canSend: '0',
          rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          readiness: 'funds-arriving',
        },
        { canReceive: '0', canSend: '0', rawAssetId: SETTLED_ASSET, readiness: 'needs-funds' },
      ],
      custody: 'service',
      readiness: 'ready',
      state: 'on',
    })
  })
})

describe('connections', () => {
  test('a lock and suspend() close the connections; the next call reconnects', async () => {
    const { fake, lock, service } = await setupRunning()

    expect(fake.openConnections()).toBe(1)
    lock()
    expect(fake.openConnections()).toBe(0)

    await service.status(SCOPE, 'active')
    expect(fake.openConnections()).toBe(1)
    service.suspend()
    expect(fake.openConnections()).toBe(0)
  })

  test('a payment in flight keeps its connection through suspend() and a lock, closing once it settles', async () => {
    const { fake, lock, service } = await setupRunning()
    const settle = fake.deferred<PaymentResult>()
    const started = fake.deferred<void>()

    fake.nextPay({ kind: 'hold', settle, started })

    const paying = service.pay(SCOPE, {
      fromRawAssetId: null,
      idempotencyKey: 'key-1',
      request: bolt11(HASH),
    })

    await started.promise
    service.suspend()
    lock()
    expect(fake.openConnections()).toBe(1)

    settle.resolve({ fee: '1', paymentHash: HASH, preimage: 'ff'.repeat(32), status: 'complete' })
    expect((await paying).status).toBe('complete')
    expect(fake.openConnections()).toBe(0)
  })

  test('a withdrawal in flight keeps its connection through suspend(), closing once it is done', async () => {
    const { fake, node, service } = await setupRunning()
    const gate = fake.hold('withdraw')
    const withdrawing = service.withdraw(SCOPE, {
      amount: SATS(10),
      idempotencyKey: 'w-1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    await settle(() => fake.calls.includes('withdraw'))
    service.suspend()
    expect(fake.openConnections()).toBe(1)

    gate.open()
    await withdrawing
    expect(node().moves).toHaveLength(1)
    expect(fake.openConnections()).toBe(0)
  })

  test('removing the account purges its record, its client state and its connection', async () => {
    const { fake, purgeAccount, service } = await setupRunning()

    await purgeAccount(SCOPE.accountGroupId)

    expect(fake.openConnections()).toBe(0)
    expect(await service.status(SCOPE, 'passive')).toEqual({ state: 'off' })
    expect(await rejectionOf(fake.client().connect(SCOPE, CHAIN))).toMatchObject({
      code: 'not-enabled',
    })
  })
})

describe('pay', () => {
  test('a key pays once: a repeat returns the first outcome', async () => {
    const { fake, service } = await setupRunning()
    const input = { fromRawAssetId: null, idempotencyKey: 'key-1', request: bolt11(HASH) }

    const [first, second] = await Promise.all([
      service.pay(SCOPE, input),
      service.pay(SCOPE, input),
    ])

    expect(first).toEqual(second)
    expect(first.status).toBe('complete')
    expect(fake.calls.filter(name => name === 'pay:bolt11')).toHaveLength(1)
  })

  test('a failed payment is failed; an unknown outcome is pending until the node reports it', async () => {
    const { fake, node, service } = await setupRunning()

    fake.nextPay({ kind: 'failed' })
    expect(
      await service.pay(SCOPE, {
        fromRawAssetId: null,
        idempotencyKey: 'key-1',
        request: bolt11('01'.repeat(32)),
      }),
    ).toEqual({
      code: 'payment-failed',
      paymentHash: '01'.repeat(32),
      status: 'failed',
    })

    fake.nextPay({ error: new LightningError('transport', 'Connection reset.'), kind: 'reject' })
    expect(
      await service.pay(SCOPE, {
        fromRawAssetId: null,
        idempotencyKey: 'key-2',
        request: bolt11(HASH),
      }),
    ).toEqual({
      paymentHash: HASH,
      status: 'pending',
    })
    expect((await service.payment(SCOPE, HASH)).status).toBe('pending')

    const [first] = (await service.activity(SCOPE, null)).items

    expect(first).toMatchObject({
      item: { detail: { paymentHash: HASH, status: 'pending' }, kind: 'payment' },
      source: 'lightning',
    })

    node().payments.push({
      ...node().payments[0]!,
      fee: '2',
      paymentHash: HASH,
      preimage: 'ee'.repeat(32),
      status: 'complete',
    })

    // The key's outcome was unknown: a repeat reads the node and returns the final result.
    expect(
      await service.pay(SCOPE, {
        fromRawAssetId: null,
        idempotencyKey: 'key-2',
        request: bolt11(HASH),
      }),
    ).toEqual({
      fee: '2',
      paymentHash: HASH,
      preimage: 'ee'.repeat(32),
      status: 'complete',
    })
    expect((await service.payment(SCOPE, HASH)).status).toBe('complete')
    expect(
      (await service.activity(SCOPE, null)).items.filter(
        entry => entry.source === 'lightning' && entry.item.kind === 'payment',
      ),
    ).toHaveLength(2)
    expect(fake.calls.filter(name => name === 'pay:bolt11')).toHaveLength(2)
  })

  test('a resolved payment tells the app, failed too', async () => {
    const { emitted, fake, service } = await setupRunning()
    const before = changes(emitted)

    fake.nextPay({ kind: 'failed' })
    await service.pay(SCOPE, {
      fromRawAssetId: null,
      idempotencyKey: 'a',
      request: bolt11('01'.repeat(32)),
    })
    expect(changes(emitted)).toBe(before + 1)

    await service.pay(SCOPE, { fromRawAssetId: null, idempotencyKey: 'b', request: bolt11(HASH) })
    expect(changes(emitted)).toBe(before + 2)
  })

  test('a payment is routing while this phone’s pay call runs, then pending until the node says', async () => {
    const { fake, service } = await setupRunning()
    const settle = fake.deferred<PaymentResult>()
    const started = fake.deferred<void>()

    fake.nextPay({ kind: 'hold', settle, started })

    const paying = service.pay(SCOPE, {
      fromRawAssetId: null,
      idempotencyKey: 'key-1',
      request: bolt11(HASH),
    })

    await started.promise
    expect(await service.payment(SCOPE, HASH)).toMatchObject({ routing: true, status: 'pending' })

    settle.resolve({ paymentHash: HASH, status: 'pending' })
    expect((await paying).status).toBe('pending')
    expect(await service.payment(SCOPE, HASH)).toMatchObject({ routing: false, status: 'pending' })
  })

  test('a payment hash pays once across keys, unless its payment failed', async () => {
    const { fake, service } = await setupRunning()

    fake.nextPay({ kind: 'failed' })
    expect(
      (
        await service.pay(SCOPE, {
          fromRawAssetId: null,
          idempotencyKey: 'a',
          request: bolt11(HASH),
        })
      ).status,
    ).toBe('failed')
    expect(
      (
        await service.pay(SCOPE, {
          fromRawAssetId: null,
          idempotencyKey: 'b',
          request: bolt11(HASH),
        })
      ).status,
    ).toBe('complete')
    expect(
      (
        await service.pay(SCOPE, {
          fromRawAssetId: null,
          idempotencyKey: 'c',
          request: bolt11(HASH),
        })
      ).status,
    ).toBe('complete')
    expect(fake.calls.filter(name => name === 'pay:bolt11')).toHaveLength(2)
  })

  test('a node not running is woken and the payment refused, leaving nothing pending', async () => {
    const { fake, node, service } = await setupRunning()
    const input = { fromRawAssetId: null, idempotencyKey: 'key-1', request: bolt11(HASH) }

    node().phase = 'stopped'

    expect(isLightningError(await rejectionOf(service.pay(SCOPE, input)), 'unavailable')).toBe(true)
    expect(node().phase).toBe('starting')
    expect(fake.calls.filter(name => name.startsWith('pay:'))).toHaveLength(0)

    node().phase = 'running'
    expect((await service.pay(SCOPE, input)).status).toBe('complete')
  })

  test('a payment ember did not forward is freed once the running node does not list it', async () => {
    const { fake, service } = await setupRunning()

    fake.nextPay({ error: new LightningError('unavailable', 'Waking.'), kind: 'reject' })
    expect(
      await service.pay(SCOPE, {
        fromRawAssetId: null,
        idempotencyKey: 'a',
        request: bolt11(HASH),
      }),
    ).toEqual({ paymentHash: HASH, status: 'pending' })

    // The hash was pending: another key joins it, finds it unknown to the node, and pays.
    expect(
      (
        await service.pay(SCOPE, {
          fromRawAssetId: null,
          idempotencyKey: 'b',
          request: bolt11(HASH),
        })
      ).status,
    ).toBe('complete')
    expect(fake.calls.filter(name => name === 'pay:bolt11')).toHaveLength(2)
  })

  test('amounts that are no u64 msat are refused before reaching the node', async () => {
    const { fake, service } = await setupRunning()

    for (const amount of ['abc', '-1', (2n ** 64n).toString()]) {
      expect(
        isLightningError(
          await rejectionOf(
            service.pay(SCOPE, {
              amount,
              fromRawAssetId: null,
              idempotencyKey: `key-${amount}`,
              request: bolt11(HASH, null),
            }),
          ),
          'invalid-request',
        ),
      ).toBe(true)
    }

    expect(
      isLightningError(
        await rejectionOf(
          service.topUp(SCOPE, {
            amount: 'abc',
            idempotencyKey: '',
            rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
          }),
        ),
        'invalid-request',
      ),
    ).toBe(true)
    expect(fake.calls.filter(name => name.startsWith('pay:'))).toHaveLength(0)
  })

  test('a rejection that did not pay frees the key', async () => {
    const { fake, service } = await setupRunning()
    const input = { fromRawAssetId: null, idempotencyKey: 'key-1', request: bolt11(HASH) }

    fake.nextPay({ error: new LightningError('invalid-request', 'Expired.'), kind: 'reject' })

    expect(isLightningError(await rejectionOf(service.pay(SCOPE, input)), 'invalid-request')).toBe(
      true,
    )
    expect((await service.pay(SCOPE, input)).status).toBe('complete')
  })

  test('an asset invoice pays Automatic (no asset named), in its own asset, or through a swap', async () => {
    const { node, service } = await setupRunning()
    const invoice = (paymentHash: string): PayableRequest => ({
      amount: '1000',
      bolt11: `lnfake1${paymentHash}`,
      kind: 'asset-invoice',
      paymentHash,
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      wrapped: fakeWrapped(FAKE_ISSUED_RAW_ASSET_ID, `lnfake1${paymentHash}`),
    })

    await service.pay(SCOPE, { fromRawAssetId: null, idempotencyKey: 'a', request: invoice(HASH) })
    await service.pay(SCOPE, {
      fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      idempotencyKey: 'b',
      request: invoice('02'.repeat(32)),
    })
    await service.pay(SCOPE, {
      fromRawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
      idempotencyKey: 'c',
      request: invoice('03'.repeat(32)),
      tier: 'fast',
    })

    expect(
      (
        await Promise.all(
          [HASH, '02'.repeat(32), '03'.repeat(32)].map(hash => service.payment(SCOPE, hash)),
        )
      ).map(({ rawAssetId, swap }) => ({ rawAssetId, swap })),
    ).toEqual([
      { rawAssetId: FAKE_ISSUED_RAW_ASSET_ID, swap: null },
      { rawAssetId: FAKE_ISSUED_RAW_ASSET_ID, swap: null },
      {
        rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
        swap: { fromRawAssetId: FAKE_NATIVE_RAW_ASSET_ID, spent: '1000' },
      },
    ])
    expect(node().payments).toHaveLength(3)
  })

  test('a BOLT11 paid with another asset goes as an asset payment, fixed amount only, never with options', async () => {
    const { fake, service } = await setupRunning()

    expect(
      await service.pay(SCOPE, {
        fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
        idempotencyKey: 'a',
        request: bolt11(HASH),
      }),
    ).toMatchObject({ status: 'complete' })
    expect(fake.calls).toContain('pay:asset')
    expect((await service.payment(SCOPE, HASH)).swap).toEqual({
      fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      spent: '1000',
    })

    const rejections = await Promise.all([
      rejectionOf(
        service.pay(SCOPE, {
          fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          idempotencyKey: 'b',
          request: bolt11('02'.repeat(32), null),
        }),
      ),
      rejectionOf(
        service.pay(SCOPE, {
          fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          idempotencyKey: 'c',
          options: { maxFee: '10' },
          request: bolt11('03'.repeat(32)),
        }),
      ),
      rejectionOf(
        service.pay(SCOPE, {
          fromRawAssetId: null,
          idempotencyKey: 'd',
          request: bolt11('04'.repeat(32)),
          tier: 'medium',
        }),
      ),
    ])

    expect(rejections.every(error => isLightningError(error, 'invalid-request'))).toBe(true)
  })

  test('the amount goes with amountless invoices only', async () => {
    const { service } = await setupRunning()

    const missing = await rejectionOf(
      service.pay(SCOPE, {
        fromRawAssetId: null,
        idempotencyKey: 'a',
        request: bolt11(HASH, null),
      }),
    )
    const extra = await rejectionOf(
      service.pay(SCOPE, {
        fromRawAssetId: null,
        amount: '5',
        idempotencyKey: 'b',
        request: bolt11(HASH),
      }),
    )

    expect(isLightningError(missing, 'invalid-request')).toBe(true)
    expect(isLightningError(extra, 'invalid-request')).toBe(true)
    expect(
      (
        await service.pay(SCOPE, {
          fromRawAssetId: null,
          amount: '5',
          idempotencyKey: 'c',
          request: bolt11(HASH, null),
        })
      ).status,
    ).toBe('complete')
  })

  test('a BOLT12 offer or invoice pays with xpay in the native asset, an amount only when it has none', async () => {
    const { fake, service } = await setupRunning()
    const offer = bolt12('lno1shop', null)
    const invoice = bolt12('lni1shop-7000', '7000')

    const rejections = await Promise.all([
      rejectionOf(
        service.pay(SCOPE, { fromRawAssetId: null, idempotencyKey: 'a', request: offer }),
      ),
      rejectionOf(
        service.pay(SCOPE, {
          amount: '5',
          fromRawAssetId: null,
          idempotencyKey: 'b',
          request: invoice,
        }),
      ),
      rejectionOf(
        service.pay(SCOPE, {
          amount: '5000',
          fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          idempotencyKey: 'c',
          request: offer,
        }),
      ),
      rejectionOf(
        service.quotePayment(SCOPE, { fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID, request: invoice }),
      ),
    ])

    expect(rejections.every(error => isLightningError(error, 'invalid-request'))).toBe(true)
    expect(fake.calls.filter(name => name.startsWith('pay:'))).toHaveLength(0)

    const paidOffer = await service.pay(SCOPE, {
      amount: '5000',
      fromRawAssetId: null,
      idempotencyKey: 'd',
      request: offer,
    })
    const paidInvoice = await service.pay(SCOPE, {
      fromRawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
      idempotencyKey: 'e',
      request: invoice,
    })

    expect(paidOffer.status).toBe('complete')
    expect(paidInvoice.status).toBe('complete')
    // The node lists each payment with the BOLT12 invoice it paid: the one an offer fetched.
    expect(await service.payment(SCOPE, paidOffer.paymentHash)).toMatchObject({
      amount: '5000',
      bolt11: null,
      bolt12: 'lni1fetched1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })
    expect(await service.payment(SCOPE, paidInvoice.paymentHash)).toMatchObject({
      amount: '7000',
      bolt12: 'lni1shop-7000',
    })
    expect(fake.calls.filter(name => name === 'pay:bolt12')).toHaveLength(2)
  })

  test('a BOLT12 payment of unknown outcome keeps its key, so a retry never pays twice', async () => {
    const { fake, service } = await setupRunning()
    const input = {
      amount: '5000',
      fromRawAssetId: null,
      idempotencyKey: 'a',
      request: bolt12('lno1shop', null),
    }

    fake.nextPay({ error: new LightningError('transport', 'Connection reset.'), kind: 'reject' })

    const unknown = await rejectionOf(service.pay(SCOPE, input))

    expect(isLightningError(unknown, 'transport')).toBe(true)
    expect(isLightningOutcomeUnknown(unknown)).toBe(true)
    expect(await rejectionOf(service.pay(SCOPE, input))).toBe(unknown)
    expect(fake.calls.filter(name => name === 'pay:bolt12')).toHaveLength(1)

    // A rejection that did not pay frees its key.
    fake.nextPay({ error: new LightningError('invalid-request', 'Expired.'), kind: 'reject' })

    const other = { ...input, idempotencyKey: 'b', request: bolt12('lno1other', null) }
    const refused = await rejectionOf(service.pay(SCOPE, other))

    expect(isLightningError(refused, 'invalid-request')).toBe(true)
    expect(isLightningOutcomeUnknown(refused)).toBe(false)
    expect((await service.pay(SCOPE, other)).status).toBe('complete')
  })

  test('a BOLT12 request of unknown outcome refuses new keys until the node lists it or it is cleared', async () => {
    const { fake, node, service } = await setupRunning()
    const transport = () => new LightningError('transport', 'Connection reset.')
    const invoice = {
      fromRawAssetId: null,
      idempotencyKey: 'a',
      request: bolt12('lni1shop-7000', '7000'),
    }
    const offer = {
      amount: '5000',
      fromRawAssetId: null,
      idempotencyKey: 'b',
      request: bolt12('lno1shop', null),
    }
    const refusal = async (input: PayInput) => {
      const error = await rejectionOf(service.pay(SCOPE, input))

      return isLightningError(error, 'invalid-state') && !isLightningOutcomeUnknown(error)
    }

    fake.nextPay({ error: transport(), kind: 'reject' })
    fake.nextPay({ error: transport(), kind: 'reject' })
    await rejectionOf(service.pay(SCOPE, invoice))
    await rejectionOf(service.pay(SCOPE, offer))

    expect(await refusal({ ...invoice, idempotencyKey: 'c' })).toBe(true)
    expect(await refusal({ ...offer, idempotencyKey: 'c' })).toBe(true)
    expect(fake.calls.filter(name => name === 'pay:bolt12')).toHaveLength(2)

    // The node lists the BOLT12 invoice paid: its payment is known now.
    node().payments.push({
      amount: '7000',
      bolt11: null,
      bolt12: 'lni1shop-7000',
      completedAt: 2_000,
      createdAt: 2_000,
      description: null,
      destination: null,
      fee: '1',
      parts: 1,
      paymentHash: 'dd'.repeat(32),
      preimage: 'ff'.repeat(32),
      providerAssetId: 'lbtc',
      sent: null,
      status: 'complete',
      swap: null,
    })
    expect((await service.pay(SCOPE, { ...invoice, idempotencyKey: 'd' })).status).toBe('complete')

    // An offer's payment lists the invoice it fetched; only clearing frees the offer.
    service.clearUnresolvedPayment(SCOPE, 'lno1shop')
    expect((await service.pay(SCOPE, { ...offer, idempotencyKey: 'd' })).status).toBe('complete')
    expect(isLightningOutcomeUnknown(await rejectionOf(service.pay(SCOPE, offer)))).toBe(true)
  })

  test('a BOLT12 payment refused before it reached the node is no unknown outcome', async () => {
    const { node, service } = await setupRunning()
    const input = {
      amount: '5000',
      fromRawAssetId: null,
      idempotencyKey: 'a',
      request: bolt12('lno1shop', null),
    }

    node().phase = 'stopped'

    const refused = await rejectionOf(service.pay(SCOPE, input))

    expect(isLightningError(refused, 'unavailable')).toBe(true)
    expect(isLightningOutcomeUnknown(refused)).toBe(false)

    node().phase = 'running'
    expect((await service.pay(SCOPE, input)).status).toBe('complete')
  })
})

describe('payment input', () => {
  test('a Lightning request reaches the node only to decode, and says why it cannot', async () => {
    const { fake, service } = await setup()
    const request = `lnfake1${HASH}`

    expect(
      isLightningError(
        await rejectionOf(
          service.parsePaymentInput({ ...SCOPE, chainId: UNSERVED_CHAIN.id }, request),
        ),
        'not-available',
      ),
    ).toBe(true)
    expect(
      isLightningError(await rejectionOf(service.parsePaymentInput(SCOPE, request)), 'not-enabled'),
    ).toBe(true)
    expect(fake.calls).toEqual([])
  })
})

describe('invoices', () => {
  test('a native invoice is shared as BOLT11 and shown uppercased; an asset invoice needs an amount', async () => {
    const { service } = await setupRunning()

    const invoice = await service.createInvoice(SCOPE, {
      amount: null,
      description: 'coffee',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    expect(invoice.shareText).toMatch(/^lnfake1/)
    expect(invoice.qrText).toBe(invoice.shareText.toUpperCase())
    expect(invoice.rawAssetId).toBe(FAKE_NATIVE_RAW_ASSET_ID)

    const assetInvoice = await service.createInvoice(SCOPE, {
      amount: '2000',
      description: 'token',
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
    })

    expect(assetInvoice.qrText).toBe(assetInvoice.shareText)
    expect(assetInvoice.shareText).toStartWith('wrapped:')

    const missingAmount = await rejectionOf(
      service.createInvoice(SCOPE, {
        amount: null,
        description: '',
        rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      }),
    )

    expect(isLightningError(missingAmount, 'invalid-request')).toBe(true)
    expect((await service.invoices(SCOPE)).map(item => item.paymentHash)).toHaveLength(2)
    expect((await service.invoice(SCOPE, invoice.paymentHash)).description).toBe('coffee')
  })

  test('a BOLT12 invoice the node issued is listed with its BOLT12 to share', async () => {
    const { node, service } = await setupRunning()

    node().invoices.push({
      amount: '1000',
      bolt11: null,
      bolt12: 'lni1issued',
      createdAt: 1_000,
      description: 'tips',
      expiresAt: null,
      label: 'offer-1',
      paidAt: 2_000,
      paymentHash: HASH,
      preimage: null,
      providerAssetId: 'lbtc',
      received: '1000',
      status: 'paid',
      wrapped: null,
    })

    expect(await service.invoices(SCOPE)).toMatchObject([
      { paymentHash: HASH, qrText: 'LNI1ISSUED', shareText: 'lni1issued' },
    ])
  })
})

const OTHER_ASSET = 'cc'.repeat(32)
const SATS = (sats: number) => String(sats * 1000)
const output = (providerAssetId: string, amount: string, fields: object = {}) => ({
  amount,
  confirmed: true,
  providerAssetId,
  reserved: false,
  ...fields,
})
const changes = (emitted: { event: WalletEventName }[]) =>
  emitted.filter(({ event }) => event === 'lightningChanged').length

/** Lets the work started so far reach the fake. */
async function settle(until: () => boolean) {
  for (let round = 0; round < 100 && !until(); round += 1) await Bun.sleep(1)
}

describe('quotes', () => {
  test('quotes the chosen asset, the first pair for the request’s own asset, and rejects without a pair', async () => {
    const { node, service } = await setupRunning()
    const request: PayableRequest = {
      amount: '1000',
      bolt11: `lnfake1${HASH}`,
      kind: 'asset-invoice',
      paymentHash: HASH,
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      wrapped: fakeWrapped(FAKE_ISSUED_RAW_ASSET_ID, `lnfake1${HASH}`),
    }

    node().pairs = [
      { from: 'lbtc', to: FAKE_ISSUED_RAW_ASSET_ID },
      { from: OTHER_ASSET, to: FAKE_ISSUED_RAW_ASSET_ID },
    ]

    expect(
      await service.quotePayment(SCOPE, { fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID, request }),
    ).toEqual({
      feeBase: '0',
      fromRawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
      ratePpm: '1000000',
      tiers: [{ fromAmount: '1000', name: 'medium', ratePpm: '1000000' }],
    })
    expect(
      (await service.quotePayment(SCOPE, { fromRawAssetId: OTHER_ASSET, request })).fromRawAssetId,
    ).toBe(OTHER_ASSET)
    expect(
      isLightningError(
        await rejectionOf(
          service.quotePayment(SCOPE, { fromRawAssetId: 'dd'.repeat(32), request }),
        ),
        'not-found',
      ),
    ).toBe(true)
    expect(
      isLightningError(
        await rejectionOf(
          service.quotePayment(SCOPE, {
            fromRawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
            request: bolt11(HASH, null),
          }),
        ),
        'invalid-request',
      ),
    ).toBe(true)
  })
})

describe('top-up', () => {
  test('quotes and sends from the wallet to a fresh address of the asset’s node wallet, in base units', async () => {
    const { emitted, fake, service } = await setupRunning()

    expect(
      await service.inspectTopUp(SCOPE, {
        amount: SATS(5_000),
        rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
      }),
    ).toMatchObject({ amount: '5000', recipientAddress: expect.stringMatching(/^node-address-/) })

    const sent = await service.topUp(SCOPE, {
      amount: SATS(7),
      idempotencyKey: 'top-up-1',
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
    })

    expect(fake.walletSends()).toEqual([
      expect.objectContaining({
        amount: '7',
        idempotencyKey: 'top-up-1',
        rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
        recipientAddress: expect.stringMatching(/^asset-address-/),
        scope: SCOPE,
        txid: sent.txid,
      }),
    ])
    expect(fake.walletLabels(sent.txid)).toEqual({ action: 'top-up', origin: 'lightning' })
    expect(changes(emitted)).toBeGreaterThan(0)
  })

  test('a send that may have been broadcast keeps its key, even through a lock', async () => {
    const { fake, lock, service } = await setupRunning()
    const input = { amount: SATS(10), idempotencyKey: 'k', rawAssetId: FAKE_NATIVE_RAW_ASSET_ID }

    fake.failNext('wallet:send', new FakeBroadcastFailure())

    const unknown = await rejectionOf(service.topUp(SCOPE, input))

    expect(unknown).toBeInstanceOf(FakeBroadcastFailure)
    expect(isLightningOutcomeUnknown(unknown)).toBe(true)

    lock()
    expect(await rejectionOf(service.topUp(SCOPE, input))).toBe(unknown)
    expect(fake.calls.filter(name => name === 'wallet:send')).toHaveLength(1)
  })

  test('all funds is the wallet’s send-all, native asset only', async () => {
    const { fake, service } = await setupRunning()
    const all = { all: true as const }

    expect(
      await service.inspectTopUp(SCOPE, { amount: all, rawAssetId: FAKE_NATIVE_RAW_ASSET_ID }),
    ).toMatchObject({ amount: '70000' })

    await service.topUp(SCOPE, {
      amount: all,
      idempotencyKey: 'top-up-1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    expect(fake.walletSends()).toEqual([expect.objectContaining({ amount: '0', sendAll: true })])
    expect(
      isLightningError(
        await rejectionOf(
          service.topUp(SCOPE, {
            amount: all,
            idempotencyKey: 'top-up-2',
            rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          }),
        ),
        'invalid-request',
      ),
    ).toBe(true)
    expect(fake.walletSends()).toHaveLength(1)
  })

  test('a key sends once; a failed send frees it; an amount below whole units sends nothing', async () => {
    const { fake, service } = await setupRunning()
    const input = { amount: SATS(10), idempotencyKey: 'k', rawAssetId: FAKE_NATIVE_RAW_ASSET_ID }

    fake.failNext('wallet:send', new Error('Broadcast refused.'))

    const refused = await rejectionOf(service.topUp(SCOPE, input))

    expect(refused).toBeInstanceOf(Error)
    expect(isLightningOutcomeUnknown(refused)).toBe(false)

    const [first, second] = await Promise.all([
      service.topUp(SCOPE, input),
      service.topUp(SCOPE, input),
    ])

    expect(first).toEqual(second)
    expect(fake.calls.filter(name => name === 'wallet:send')).toHaveLength(2)
    expect(
      isLightningError(
        await rejectionOf(service.topUp(SCOPE, { ...input, amount: '1500', idempotencyKey: 'x' })),
        'invalid-request',
      ),
    ).toBe(true)
    expect(fake.walletSends()).toHaveLength(1)
  })
})

describe('withdraw', () => {
  test('reviews confirmed funds, the reserve kept while channels exist, and the fee balance for assets', async () => {
    const { node, service } = await setupRunning()

    node().funds = {
      feeBalance: SATS(500),
      outputs: [
        output('lbtc', SATS(100)),
        output('lbtc', SATS(20), { confirmed: false }),
        output('lbtc', SATS(30), { reserved: true }),
        output(FAKE_ISSUED_RAW_ASSET_ID, SATS(4)),
      ],
    }
    node().emergencyReserve = SATS(25)

    expect(
      await service.inspectWithdraw(SCOPE, {
        amount: { all: true },
        rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
      }),
    ).toEqual({
      available: SATS(100),
      feeBalance: null,
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
      reserve: null,
    })

    node().channels = [channel({ id: 'c1' })]

    expect(
      (
        await service.inspectWithdraw(SCOPE, {
          amount: { all: true },
          rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
        })
      ).reserve,
    ).toBe(SATS(25))
    expect(
      await service.inspectWithdraw(SCOPE, {
        amount: { all: true },
        rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      }),
    ).toEqual({
      available: SATS(4),
      feeBalance: SATS(500),
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      reserve: null,
    })
  })

  test('sends the node’s funds to a fresh wallet address and labels the transaction', async () => {
    const { fake, node, service } = await setupRunning()

    const { txid } = await service.withdraw(SCOPE, {
      amount: { all: true },
      feeRate: 'urgent',
      idempotencyKey: 'w-1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    expect(node().moves).toEqual([
      {
        address: expect.stringMatching(/^wallet-address-/),
        amount: { all: true },
        feeRate: 'urgent',
        kind: 'withdraw',
        txid,
      },
    ])
    expect(fake.walletLabels(txid)).toEqual({ action: 'withdraw', origin: 'lightning' })
  })

  test('once the node sent, a failed label leaves the withdrawal done under its key', async () => {
    const { fake, node, service } = await setupRunning()
    const input = { amount: SATS(10), idempotencyKey: 'w-1', rawAssetId: FAKE_NATIVE_RAW_ASSET_ID }

    fake.failNext('wallet:label', new Error('The wallet is locked.'))

    const first = await service.withdraw(SCOPE, input)

    expect(await service.withdraw(SCOPE, input)).toEqual(first)
    expect(node().moves).toHaveLength(1)
  })

  test('an asset needs a fee balance; "all" sends the confirmed asset funds in whole units', async () => {
    const { node, service } = await setupRunning()
    const input = {
      amount: { all: true as const },
      idempotencyKey: 'w-1',
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
    }

    node().funds = { feeBalance: '0', outputs: [output(FAKE_ISSUED_RAW_ASSET_ID, SATS(4))] }
    expect(
      isLightningError(await rejectionOf(service.withdraw(SCOPE, input)), 'invalid-state'),
    ).toBe(true)

    node().funds.feeBalance = SATS(1)
    await service.withdraw(SCOPE, input)

    expect(node().moves).toEqual([
      expect.objectContaining({
        amount: SATS(4),
        kind: 'send-asset',
        providerAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      }),
    ])
  })

  test('a withdrawal of unknown outcome never sends again under its key', async () => {
    const { fake, node, service } = await setupRunning()
    const input = {
      amount: SATS(10),
      idempotencyKey: 'w-1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    }

    fake.failNext('withdraw', new LightningError('transport', 'Connection reset.'))

    const unknown = await rejectionOf(service.withdraw(SCOPE, input))

    expect(isLightningError(unknown, 'transport')).toBe(true)
    expect(isLightningOutcomeUnknown(unknown)).toBe(true)
    expect(await rejectionOf(service.withdraw(SCOPE, input))).toBe(unknown)
    expect(fake.calls.filter(name => name === 'withdraw')).toHaveLength(1)

    await service.withdraw(SCOPE, { ...input, idempotencyKey: 'w-2' })
    expect(node().moves).toHaveLength(1)
  })

  test('a withdrawal refused while the node wakes moved nothing: no unknown outcome, the key is free', async () => {
    const { node, service } = await setupRunning()
    const input = { amount: SATS(10), idempotencyKey: 'w-1', rawAssetId: FAKE_NATIVE_RAW_ASSET_ID }

    node().phase = 'stopped'

    const refused = await rejectionOf(service.withdraw(SCOPE, input))

    expect(isLightningError(refused, 'unavailable')).toBe(true)
    expect(isLightningOutcomeUnknown(refused)).toBe(false)

    node().phase = 'running'
    await service.withdraw(SCOPE, input)
    expect(node().moves).toHaveLength(1)
  })
})

describe('channels', () => {
  test('opens a native channel with the swap service, connecting first', async () => {
    const { emitted, fake, node, service } = await setupRunning()

    const opened = await service.openChannel(SCOPE, {
      amount: SATS(100_000),
      announce: false,
      feeRate: 'slow',
      idempotencyKey: 'open-1',
      minConf: 1,
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    expect(fake.calls.indexOf('connectPeer')).toBeLessThan(fake.calls.indexOf('openChannel'))
    expect(node().moves).toEqual([
      {
        amount: SATS(100_000),
        announce: false,
        feeRate: 'slow',
        kind: 'open-channel',
        minConf: 1,
        peerId: '02swap',
        providerAssetId: 'lbtc',
        txid: opened.txid,
      },
    ])
    expect(changes(emitted)).toBeGreaterThan(0)
  })

  test('an asset channel needs 3,000 sat of fee balance and takes no native options', async () => {
    const { fake, node, service } = await setupRunning()
    const input = {
      amount: SATS(5),
      announce: true,
      idempotencyKey: 'open-1',
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
    }

    node().funds.feeBalance = SATS(2_999)
    expect(
      isLightningError(await rejectionOf(service.openChannel(SCOPE, input)), 'invalid-state'),
    ).toBe(true)
    expect(
      isLightningError(
        await rejectionOf(
          service.openChannel(SCOPE, { ...input, idempotencyKey: 'x', minConf: 1 }),
        ),
        'invalid-request',
      ),
    ).toBe(true)
    expect(fake.calls).not.toContain('connectPeer')

    node().funds.feeBalance = SATS(3_000)
    await service.openChannel(SCOPE, input)
    expect(node().moves).toEqual([
      expect.objectContaining({ kind: 'open-channel', providerAssetId: FAKE_ISSUED_RAW_ASSET_ID }),
    ])
  })

  test('without a swap service nothing opens', async () => {
    const { node, service } = await setupRunning()

    expect(await service.advanced.swapService(SCOPE)).toEqual({
      address: 'swap.example:9735',
      nodeId: '02swap',
    })

    node().swapService = null
    expect(await service.advanced.swapService(SCOPE)).toBeNull()

    expect(
      isLightningError(
        await rejectionOf(
          service.openChannel(SCOPE, {
            amount: SATS(10),
            announce: true,
            idempotencyKey: 'open-1',
            rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
          }),
        ),
        'not-found',
      ),
    ).toBe(true)
    expect(node().moves).toEqual([])
  })

  test('opens run one at a time per scope, and a repeated key opens once', async () => {
    const { fake, node, service } = await setupRunning()
    const input = {
      amount: SATS(10),
      announce: true,
      idempotencyKey: 'open-1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    }
    const opens = () => fake.calls.filter(name => name === 'openChannel').length
    const gate = fake.hold('openChannel')
    const first = service.openChannel(SCOPE, input)
    const repeat = service.openChannel(SCOPE, input)
    const second = service.openChannel(SCOPE, { ...input, idempotencyKey: 'open-2' })

    await settle(() => opens() > 0)
    await settle(() => opens() > 1)
    expect(opens()).toBe(1)

    gate.open()
    expect(await first).toEqual(await repeat)
    await second
    expect(node().moves).toHaveLength(2)
  })

  test('lists channels with peer aliases and asset ids, and closed ones; closes one', async () => {
    const { emitted, node, service } = await setupRunning()
    const closed = {
      cause: 'user' as const,
      closer: 'local' as const,
      finalToUs: SATS(5),
      fundingTxid: 'ff'.repeat(32),
      id: 'old',
      isPrivate: false,
      lastCommitmentTxid: null,
      opener: 'local' as const,
      peerId: '02swap',
      shortChannelId: null,
      total: SATS(10),
    }

    node().channels = [channel({ id: 'c1', providerAssetId: FAKE_ISSUED_RAW_ASSET_ID })]
    node().closedChannels = [closed]
    node().aliases = { '02swap': 'swap service' }

    expect(await service.advanced.channels(SCOPE)).toEqual({
      closed: [closed],
      open: [
        expect.objectContaining({
          id: 'c1',
          peerAlias: 'swap service',
          rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
        }),
      ],
    })
    expect(await service.advanced.closeChannel(SCOPE, 'c1')).toMatchObject({ closeType: 'mutual' })
    expect(node().channels[0]?.state).toBe('closing')
    expect(changes(emitted)).toBeGreaterThan(0)
  })

  test('a peer alias that cannot be read shows none; the list still comes', async () => {
    const { fake, node, service } = await setupRunning()

    node().channels = [channel({ id: 'c1' })]
    fake.failNext('nodeAlias', new LightningError('provider', 'No gossip.'))

    expect((await service.advanced.channels(SCOPE)).open).toEqual([
      expect.objectContaining({ id: 'c1', peerAlias: null }),
    ])
  })
})

describe('advanced', () => {
  test('node addresses, UTXOs and history name the chain’s asset ids; history merges both wallets', async () => {
    const { node, service } = await setupRunning()

    expect(await service.advanced.nodeReceiveAddress(SCOPE, FAKE_NATIVE_RAW_ASSET_ID)).toMatch(
      /^node-address-/,
    )
    expect(await service.advanced.nodeReceiveAddress(SCOPE, FAKE_ISSUED_RAW_ASSET_ID)).toMatch(
      /^asset-address-/,
    )

    node().utxos = [
      {
        address: null,
        amount: SATS(1),
        blockHeight: 90,
        confirmations: null,
        providerAssetId: 'lbtc',
        reserved: false,
        status: 'confirmed',
        txid: 't1',
        vout: 0,
        wallet: 'lightning',
      },
    ]
    expect((await service.advanced.utxos(SCOPE))[0]?.rawAssetId).toBe(FAKE_NATIVE_RAW_ASSET_ID)

    node().transactions = [
      {
        blockHeight: 90,
        inputs: [],
        outputs: [{ amount: SATS(1), index: 0, isFee: false }],
        txid: 't1',
      },
      { blockHeight: 95, inputs: [], outputs: [], txid: 't2' },
    ]
    node().assetTransactions = [
      {
        amounts: [{ amount: '-1000', providerAssetId: 'lbtc' }],
        blockHeight: 90,
        fee: '100',
        outputs: [],
        time: 5_000,
        txid: 't1',
      },
      { amounts: [], blockHeight: null, fee: '0', outputs: [], time: null, txid: 't3' },
    ]

    const history = await service.advanced.nodeHistory(SCOPE)

    expect(history.map(transaction => transaction.txid)).toEqual(['t3', 't2', 't1'])
    expect(history[2]).toMatchObject({
      assets: { amounts: [{ amount: '-1000', rawAssetId: FAKE_NATIVE_RAW_ASSET_ID }] },
      lightning: { outputs: [{ amount: SATS(1) }] },
      time: 5_000,
    })
  })

  test('the fee balance shows its asset-channel minimum; a top-up moves node funds to the asset wallet once per key', async () => {
    const { node, service } = await setupRunning()

    node().funds.feeBalance = SATS(10)
    expect(await service.advanced.feeBalance(SCOPE)).toEqual({
      assetChannelMinimum: SATS(3_000),
      balance: SATS(10),
    })

    const input = { amount: SATS(5_000), idempotencyKey: 'fee-1' }
    const [first, second] = await Promise.all([
      service.advanced.topUpFeeBalance(SCOPE, input),
      service.advanced.topUpFeeBalance(SCOPE, input),
    ])

    expect(first).toEqual(second)
    expect(node().moves).toEqual([
      expect.objectContaining({
        address: expect.stringMatching(/^asset-address-/),
        amount: SATS(5_000),
        kind: 'withdraw',
      }),
    ])
  })

  test('a node send goes to the given address under the withdraw rules', async () => {
    const { node, service } = await setupRunning()

    await service.advanced.nodeSend(SCOPE, {
      address: 'ex1q-elsewhere',
      amount: SATS(3),
      idempotencyKey: 's-1',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    expect(node().moves).toEqual([
      expect.objectContaining({ address: 'ex1q-elsewhere', amount: SATS(3), kind: 'withdraw' }),
    ])
    expect(
      isLightningError(
        await rejectionOf(
          service.advanced.nodeSend(SCOPE, {
            address: 'ex1q-elsewhere',
            amount: SATS(3),
            feeRate: 'slow',
            idempotencyKey: 's-2',
            rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          }),
        ),
        'invalid-request',
      ),
    ).toBe(true)
  })
})

describe('faucet', () => {
  test('exists on test networks only', async () => {
    const { fake, service } = await setupRunning({ isTestNetwork: false })

    expect(
      isLightningError(
        await rejectionOf(service.advanced.faucet(SCOPE, FAKE_NATIVE_RAW_ASSET_ID)),
        'not-available',
      ),
    ).toBe(true)
    expect(
      isLightningError(
        await rejectionOf(service.advanced.claimFaucet(SCOPE, FAKE_NATIVE_RAW_ASSET_ID)),
        'not-available',
      ),
    ).toBe(true)
    expect(fake.calls).toEqual([])
  })

  test('a claim pays once; a refused claim returns the faucet read again', async () => {
    const { node, service } = await setupRunning()

    node().faucets = {
      lbtc: {
        amount: SATS(100),
        balance: null,
        enabled: true,
        intervalSecs: 3_600,
        nextClaimAt: null,
        unlimited: false,
      },
    }

    expect(await service.advanced.claimFaucet(SCOPE, FAKE_NATIVE_RAW_ASSET_ID)).toMatchObject({
      claim: { amount: SATS(100), nextClaimAt: 1_000_000 },
      status: 'claimed',
    })
    expect(await service.advanced.claimFaucet(SCOPE, FAKE_NATIVE_RAW_ASSET_ID)).toEqual({
      code: 'invalid-state',
      faucet: expect.objectContaining({ enabled: true, nextClaimAt: 1_000_000 }),
      status: 'refused',
    })
    expect(await service.advanced.claimFaucet(SCOPE, FAKE_ISSUED_RAW_ASSET_ID)).toEqual({
      code: 'not-found',
      faucet: expect.objectContaining({ enabled: false }),
      status: 'refused',
    })
  })
})

describe('activity', () => {
  test('merges the wallet’s top-ups and withdrawals, not its other transactions', async () => {
    const { fake, service } = await setupRunning()
    const { txid } = await service.topUp(SCOPE, {
      amount: SATS(1),
      idempotencyKey: 't',
      rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
    })

    fake.walletActivity.push(
      { changes: [], feeSats: '1', timestamp: 3, txid },
      { changes: [], feeSats: '1', timestamp: 2, txid: 'unrelated' },
    )
    await service.pay(SCOPE, { fromRawAssetId: null, idempotencyKey: 'p', request: bolt11(HASH) })

    const page = await service.activity(SCOPE, null)

    expect(
      page.items.map(entry => (entry.source === 'wallet' ? entry.entry.txid : entry.source)),
    ).toEqual([txid, 'lightning'])
    expect(page.nextCursor).toBeNull()
  })

  test('with every wallet entry, of all assets or one asset, the Lightning items stay', async () => {
    const { fake, service } = await setupRunning()
    const change = (rawAssetId: string) => [{ amountSats: '-1', rawAssetId }]

    fake.walletActivity.push(
      { changes: change(FAKE_NATIVE_RAW_ASSET_ID), feeSats: '1', timestamp: 3, txid: 'native' },
      { changes: change(FAKE_ISSUED_RAW_ASSET_ID), feeSats: '1', timestamp: 2, txid: 'issued' },
    )
    await service.pay(SCOPE, { fromRawAssetId: null, idempotencyKey: 'p', request: bolt11(HASH) })

    const txids = async (rawAssetId?: string) =>
      (await service.activity(SCOPE, null, { rawAssetId, walletEntries: 'all' })).items.map(entry =>
        entry.source === 'wallet' ? entry.entry.txid : entry.source,
      )

    expect(await txids()).toEqual(['native', 'issued', 'lightning'])
    expect(await txids(FAKE_ISSUED_RAW_ASSET_ID)).toEqual(['issued', 'lightning'])
  })
})
