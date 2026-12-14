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
import type { LightningScope, PayableRequest, PaymentResult } from './contract'
import { createLightningService } from './createLightningService'
import { isLightningError, LightningError } from './errors'
import {
  createLightningNodeRecords,
  createLightningNodesStore,
  type LightningNodeRecords,
} from './nodeRecords'
import {
  createFakeLightning,
  FAKE_ISSUED_RAW_ASSET_ID,
  FAKE_NATIVE_RAW_ASSET_ID,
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

async function setup() {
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
    chainGroups: [{ id: 'liquid', lightning: fake.capability({ chainIds: [CHAIN.id] }) }],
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
async function setupRunning() {
  const context = await setup()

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

  test('a registrar failure surfaces its code and stores nothing', async () => {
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

  test('a node on another network than the chain is failed: wrong-network', async () => {
    const { node, service } = await setupRunning()

    node().network = 'liquid-testnet'

    expect(await service.status(SCOPE, 'active')).toEqual({
      code: 'wrong-network',
      state: 'failed',
    })
  })

  test('a changed endpoint re-attaches the node before it is used', async () => {
    const { fake, service } = await setupRunning()

    fake.rotateEndpoint({ data: { url: 'fake://two' }, id: 'endpoint-2', provider: 'fake' })

    expect(await service.status(SCOPE, 'active')).toMatchObject({ state: 'on' })
    expect(fake.calls.indexOf('recover')).toBeGreaterThanOrEqual(0)
    expect(fake.calls.indexOf('recover')).toBeLessThan(fake.calls.indexOf('connect'))
  })

  test('rejected credentials are renewed once, then reported', async () => {
    const { fake, service } = await setupRunning()

    fake.rejectIssuedCredentials()
    expect(await service.status(SCOPE, 'active')).toMatchObject({ state: 'on' })
    expect(fake.calls).toContain('recover')

    fake.failNext('phase', new LightningError('credentials', 'Rejected.'))
    fake.failNext('phase', new LightningError('credentials', 'Rejected.'))
    expect(await service.status(SCOPE, 'active')).toEqual({ code: 'credentials', state: 'failed' })
  })

  test('readiness and balances come from channels by normalised state and on-chain funds', async () => {
    const { node, service } = await setupRunning()
    const SETTLED_ASSET = 'cc'.repeat(32)

    node().funds = {
      feeBalance: '3000000',
      outputs: [
        { amount: '5000', confirmed: true, providerAssetId: 'lbtc' },
        { amount: '7000', confirmed: false, providerAssetId: FAKE_ISSUED_RAW_ASSET_ID },
        // Confirmed and left on the node: waiting, but not "arriving".
        { amount: '9000', confirmed: true, providerAssetId: SETTLED_ASSET },
      ],
    }
    node().channels = [
      {
        id: 'c1',
        ours: '100',
        peerId: 'swap',
        providerAssetId: 'lbtc',
        providerState: 'CHANNELD_NORMAL',
        receivable: '900',
        spendable: '90',
        state: 'normal',
      },
      {
        id: 'c2',
        ours: '40',
        peerId: 'swap',
        providerAssetId: 'lbtc',
        providerState: 'ONCHAIN',
        receivable: '0',
        spendable: '0',
        state: 'closing',
      },
      {
        id: 'c3',
        ours: '999',
        peerId: 'swap',
        providerAssetId: 'lbtc',
        providerState: 'CLOSED',
        receivable: '0',
        spendable: '0',
        state: 'closed',
      },
    ]

    expect(await service.balances(SCOPE)).toEqual({
      assets: [
        {
          canReceive: '900',
          canSend: '90',
          inChannels: '100',
          moving: '40',
          rawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
          waiting: '5000',
        },
        {
          canReceive: '0',
          canSend: '0',
          inChannels: '0',
          moving: '0',
          rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
          waiting: '7000',
        },
        {
          canReceive: '0',
          canSend: '0',
          inChannels: '0',
          moving: '0',
          rawAssetId: SETTLED_ASSET,
          waiting: '9000',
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

    const paying = service.pay(SCOPE, { idempotencyKey: 'key-1', request: bolt11(HASH) })

    await started.promise
    service.suspend()
    lock()
    expect(fake.openConnections()).toBe(1)

    settle.resolve({ fee: '1', paymentHash: HASH, preimage: 'ff'.repeat(32), status: 'complete' })
    expect((await paying).status).toBe('complete')
    expect(fake.openConnections()).toBe(0)
  })

  test('removing the account purges its record and closes its connection', async () => {
    const { fake, purgeAccount, service } = await setupRunning()

    await purgeAccount(SCOPE.accountGroupId)

    expect(fake.openConnections()).toBe(0)
    expect(await service.status(SCOPE, 'passive')).toEqual({ state: 'off' })
  })
})

describe('pay', () => {
  test('a key pays once: a repeat returns the first outcome', async () => {
    const { fake, service } = await setupRunning()
    const input = { idempotencyKey: 'key-1', request: bolt11(HASH) }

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
      await service.pay(SCOPE, { idempotencyKey: 'key-1', request: bolt11('01'.repeat(32)) }),
    ).toEqual({
      code: 'payment-failed',
      paymentHash: '01'.repeat(32),
      status: 'failed',
    })

    fake.nextPay({ error: new LightningError('transport', 'Connection reset.'), kind: 'reject' })
    expect(await service.pay(SCOPE, { idempotencyKey: 'key-2', request: bolt11(HASH) })).toEqual({
      paymentHash: HASH,
      status: 'pending',
    })
    expect((await service.payment(SCOPE, HASH)).status).toBe('pending')

    const [first] = await service.activity(SCOPE)

    expect(first).toMatchObject({
      detail: { paymentHash: HASH, status: 'pending' },
      kind: 'payment',
    })

    node().payments.push({
      ...node().payments[0]!,
      fee: '2',
      paymentHash: HASH,
      preimage: 'ee'.repeat(32),
      status: 'complete',
    })

    // The key's outcome was unknown: a repeat reads the node and returns the final result.
    expect(await service.pay(SCOPE, { idempotencyKey: 'key-2', request: bolt11(HASH) })).toEqual({
      fee: '2',
      paymentHash: HASH,
      preimage: 'ee'.repeat(32),
      status: 'complete',
    })
    expect((await service.payment(SCOPE, HASH)).status).toBe('complete')
    expect((await service.activity(SCOPE)).filter(item => item.kind === 'payment')).toHaveLength(2)
    expect(fake.calls.filter(name => name === 'pay:bolt11')).toHaveLength(2)
  })

  test('a payment hash pays once across keys, unless its payment failed', async () => {
    const { fake, service } = await setupRunning()

    fake.nextPay({ kind: 'failed' })
    expect((await service.pay(SCOPE, { idempotencyKey: 'a', request: bolt11(HASH) })).status).toBe(
      'failed',
    )
    expect((await service.pay(SCOPE, { idempotencyKey: 'b', request: bolt11(HASH) })).status).toBe(
      'complete',
    )
    expect((await service.pay(SCOPE, { idempotencyKey: 'c', request: bolt11(HASH) })).status).toBe(
      'complete',
    )
    expect(fake.calls.filter(name => name === 'pay:bolt11')).toHaveLength(2)
  })

  test('a rejection that did not pay frees the key', async () => {
    const { fake, service } = await setupRunning()
    const input = { idempotencyKey: 'key-1', request: bolt11(HASH) }

    fake.nextPay({ error: new LightningError('invalid-request', 'Expired.'), kind: 'reject' })

    expect(isLightningError(await rejectionOf(service.pay(SCOPE, input)), 'invalid-request')).toBe(
      true,
    )
    expect((await service.pay(SCOPE, input)).status).toBe('complete')
  })

  test('an asset invoice is paid in its own asset, with no swap', async () => {
    const { fake, node, service } = await setupRunning()
    const request: PayableRequest = {
      amount: '5000',
      bolt11: `lnfake1${HASH}`,
      kind: 'asset-invoice',
      paymentHash: HASH,
      rawAssetId: FAKE_ISSUED_RAW_ASSET_ID,
      wrapped: 'wrapped-invoice',
    }

    expect((await service.pay(SCOPE, { idempotencyKey: 'key-1', request })).status).toBe('complete')
    expect(fake.calls).toContain('pay:asset-invoice')
    expect(node().payments[0]?.providerAssetId).toBe(FAKE_ISSUED_RAW_ASSET_ID)
  })

  test('the amount goes with amountless invoices only', async () => {
    const { service } = await setupRunning()

    const missing = await rejectionOf(
      service.pay(SCOPE, { idempotencyKey: 'a', request: bolt11(HASH, null) }),
    )
    const extra = await rejectionOf(
      service.pay(SCOPE, { amount: '5', idempotencyKey: 'b', request: bolt11(HASH) }),
    )

    expect(isLightningError(missing, 'invalid-request')).toBe(true)
    expect(isLightningError(extra, 'invalid-request')).toBe(true)
    expect(
      (await service.pay(SCOPE, { amount: '5', idempotencyKey: 'c', request: bolt11(HASH, null) }))
        .status,
    ).toBe('complete')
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
    expect(assetInvoice.shareText).toStartWith('wrapped(')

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
})
