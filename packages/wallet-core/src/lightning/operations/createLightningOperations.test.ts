import { describe, expect, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import type { ChainRecord } from '../../chains/ChainRecord'
import type { WalletEventListener } from '../../ports'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../testing/memoryPorts'
import { rejectionOf } from '../../testing/rejection'
import { createSecureVault } from '../../vault/createSecureVault'
import type { LightningScope, NodeFunds } from '../contract'
import { createLightningService } from '../createLightningService'
import { isLightningError, LightningError } from '../errors'
import { createLightningNodeRecords, createLightningNodesStore } from '../nodeRecords'
import {
  createFakeLightning,
  FakeBroadcastFailure,
  fakeChannel,
  FAKE_ISSUED_ASSET_ID as ISSUED,
  FAKE_NATIVE_ASSET_ID as NATIVE,
  FAKE_PROVIDER_NATIVE,
} from '../testing/createFakeLightning'
import { createLightningOperationRecords, createLightningOperationsStore } from './operationRecords'

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}
const CHAIN: ChainRecord = {
  family: 'bitcoin',
  id: 'bip122:regtest',
  name: 'Regtest',
  settings: { esploraUrl: 'http://regtest.invalid', network: 'regtest' },
}
const SCOPE: LightningScope = { accountGroupId: 'account-group:1', chainId: CHAIN.id }
const SATS = (sats: number) => String(sats * 1000)
const RESERVE = 25_000
/** Fees that read easily: an opening 300, a close 290, a send 260, an asset's opening 2,900. */
const FEES = {
  close: SATS(290),
  open: SATS(300),
  openIssued: SATS(2_900),
  openIssuedPerInput: SATS(100),
  perInput: SATS(0),
  send: SATS(260),
  sendIssued: SATS(370),
  sendIssuedPerInput: SATS(70),
}
const lost = () => new LightningError('transport', 'Connection reset.')

/**
 * The phone's vault and the world (nodes, network) outlive the process: `launch` starts the app
 * anew over them, unlocked. The runner's timer never fires; `tick` makes its pass.
 */
async function setup() {
  const fake = createFakeLightning()
  const clock = createManualClock()
  const outdated: LightningScope[] = []
  const vault = createSecureVault({
    clock,
    crypto: bunCryptoPort,
    kv: createMemoryKeyValueStore(),
    secureKeys: createMemorySecureKeyStore(),
  })

  await vault.create()

  const launch = () => {
    let next: (() => void) | null = null
    const listeners = new Set<WalletEventListener>()
    const { service } = createLightningService({
      client: fake.client({ chainIds: [CHAIN.id] }),
      clock,
      crypto: bunCryptoPort,
      events: {
        emit: (_event, payload) => {
          for (const listener of listeners) listener(payload ?? {})
        },
        on: (_event, listener) => {
          listeners.add(listener)

          return () => listeners.delete(listener)
        },
      },
      families: { bitcoin: { lightning: fake.adapter() } },
      listChains: async () => [CHAIN],
      logger: silent,
      onLocked: () => () => {},
      onUnlocked: () => () => {},
      outdateBalance: scope => outdated.push(scope),
      operationRecords: createLightningOperationRecords(
        createLightningOperationsStore(vault.storage),
      ),
      operationTimer: callback => {
        next = callback

        return () => {
          if (next === callback) next = null
        }
      },
      records: createLightningNodeRecords(createLightningNodesStore(vault.storage)),
    })
    const operation = async () => (await service.operations.list(SCOPE))[0]

    return {
      operation,
      service,
      tick: async () => {
        // The first may join a pass under way since before the test's last change.
        await service.resume()
        await service.resume()

        return operation()
      },
      /** Whether the runner means to look again by itself. */
      isWaiting: () => next !== null,
    }
  }
  const app = launch()

  await app.service.enable(SCOPE)

  const node = fake.nodes()[0]!

  node.phase = 'running'
  node.fees = FEES
  node.emergencyReserve = SATS(RESERVE)
  await app.service.status(SCOPE, 'active')
  await app.service.resume()

  const setFunds = (native: number, { issued = 0 } = {}) => {
    const output = (providerAssetId: string, sats: number) => ({
      amount: SATS(sats),
      confirmed: true,
      providerAssetId,
      reserved: false,
      txid: `funds-${sats}`,
    })

    node.funds = {
      outputs: [
        ...(native ? [output(FAKE_PROVIDER_NATIVE, native)] : []),
        ...(issued ? [output(ISSUED, issued)] : []),
      ],
    }
    node.utxos = native
      ? [
          {
            address: null,
            amount: SATS(native),
            blockHeight: 1,
            confirmations: null,
            providerAssetId: FAKE_PROVIDER_NATIVE,
            reserved: false,
            status: 'confirmed',
            txid: `funds-${native}`,
            vout: 0,
          },
        ]
      : []
  }

  return {
    ...app,
    clock,
    fake,
    /** The scopes whose wallet balance was to be read again, in order. */
    outdated,
    /** The process dies and the app starts again, unlocked. */
    launch: async () => {
      app.service.suspend()

      const next = launch()

      await next.service.resume()

      return next
    },
    /** A block: every transaction on the node confirms, with `txid` among them. */
    mine: (txid?: string | null) => {
      for (const transaction of [...node.transactions, ...node.assetTransactions]) {
        transaction.blockHeight ??= 100
      }
      if (txid && !node.transactions.some(known => known.txid === txid)) {
        node.transactions.push({ blockHeight: 100, inputs: [], outputs: [], txid })
      }
    },
    node,
    openChannelNow: () => {
      for (const channel of node.channels) {
        if (channel.state === 'opening') channel.state = 'normal'
      }
    },
    setFunds,
  }
}

const stepsOf = (operation: { steps: { kind: string; status: string }[] } | undefined) =>
  operation?.steps.map(({ kind, status }) => `${kind} ${status}`)

describe('planning an opening', () => {
  test('an empty node takes the amount, its reserve and the fee from the wallet', async () => {
    const { service } = await setup()

    expect(
      await service.operations.planOpenChannel(SCOPE, { amount: SATS(100_000), assetId: NATIVE }),
    ).toMatchObject({
      free: '0',
      fromNode: '0',
      fromWallet: SATS(125_300),
      reserve: SATS(RESERVE),
      steps: [{ amount: SATS(125_300), kind: 'top-up' }, { kind: 'open' }],
    })
  })

  test('the node’s free money goes first; enough of it needs no top-up', async () => {
    const { service, setFunds } = await setup()

    setFunds(45_300)
    expect(
      await service.operations.planOpenChannel(SCOPE, { amount: SATS(100_000), assetId: NATIVE }),
    ).toMatchObject({
      free: SATS(20_000),
      fromNode: SATS(20_000),
      fromWallet: SATS(80_000),
      reserve: '0',
    })
    expect(
      await service.operations.planOpenChannel(SCOPE, { amount: SATS(20_000), assetId: NATIVE }),
    ).toMatchObject({ fee: SATS(300), fromWallet: '0', steps: [{ kind: 'open' }] })
  })

  test('an asset pays its fees from the node’s native funds; too little of them comes from the wallet, first', async () => {
    const { service, setFunds } = await setup()
    const plan = () =>
      service.operations.planOpenChannel(SCOPE, { amount: SATS(50), assetId: ISSUED })

    // Just enough: the reserve is not held back from an asset's fees.
    setFunds(3_000, { issued: 50 })
    expect(await plan()).toMatchObject({ nativeTopUp: null, steps: [{ kind: 'open' }] })

    setFunds(2_999, { issued: 40 })
    expect(await plan()).toMatchObject({
      fromNode: SATS(40),
      fromWallet: SATS(10),
      nativeTopUp: SATS(2_001),
      steps: [
        { amount: SATS(2_001), assetId: NATIVE, kind: 'top-up' },
        { amount: SATS(10), assetId: ISSUED, kind: 'top-up' },
        { assetId: ISSUED, kind: 'open' },
      ],
    })
  })

  test('the native funds an asset’s waiting opening counts on are nobody else’s', async () => {
    const { node, service, setFunds } = await setup()

    setFunds(4_000, { issued: 50 })
    // Still confirming, so the opening waits with its fees unpaid.
    for (const output of node.funds.outputs) output.confirmed = false
    await service.operations.openChannel(SCOPE, {
      amount: SATS(50),
      assetId: ISSUED,
      operationId: 'open-1',
    })

    expect(
      await service.operations.inspectWithdraw(SCOPE, { amount: { all: true }, assetId: NATIVE }),
    ).toMatchObject({ free: SATS(4_000 - 3_000 - 260) })
  })

  test('the reserve and the fee a waiting native opening counts on are nobody else’s', async () => {
    const { node, service, setFunds } = await setup()

    setFunds(100_000 + RESERVE + 300, { issued: 50 })
    for (const output of node.funds.outputs) output.confirmed = false
    await service.operations.openChannel(SCOPE, {
      amount: SATS(100_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })

    expect(
      await service.operations.planOpenChannel(SCOPE, { amount: SATS(50), assetId: ISSUED }),
    ).toMatchObject({ nativeTopUp: SATS(5_000) })
    expect(
      await service.operations.inspectWithdraw(SCOPE, { amount: { all: true }, assetId: NATIVE }),
    ).toMatchObject({ free: '0' })
  })

  test('money in many small outputs costs more to move, which the node is topped up for', async () => {
    const { node, service, setFunds } = await setup()

    setFunds(3_100, { issued: 10 })
    node.funds.outputs.push(
      ...[1, 2, 3, 4].map(at => ({ ...node.funds.outputs[1]!, txid: `small-${at}` })),
    )

    const plan = (sats: number) =>
      service.operations.planOpenChannel(SCOPE, { amount: SATS(sats), assetId: ISSUED })

    // Two of the five outputs: 3,000 is still enough.
    expect(await plan(20)).toMatchObject({ nativeTopUp: null })
    // All five and the top-up's own: 2,900 and five more inputs.
    expect(await plan(50)).toMatchObject({
      nativeTopUp: SATS(1_900),
      steps: [{ kind: 'top-up' }, { fee: SATS(3_400), kind: 'open' }],
    })
    expect(
      await service.operations.inspectWithdraw(SCOPE, { amount: { all: true }, assetId: ISSUED }),
    ).toMatchObject({ fee: SATS(370 + 4 * 70), nativeTopUp: null })
  })
})

describe('opening a channel', () => {
  test('tops the node up, waits for the block, opens, and is done once the channel is usable', async () => {
    const { fake, mine, node, openChannelNow, operation, service, setFunds, tick } = await setup()

    const started = await service.operations.openChannel(SCOPE, {
      amount: SATS(100_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })

    expect(stepsOf(started)).toEqual(['top-up sent', 'open waiting'])
    expect(fake.walletSends()).toEqual([
      expect.objectContaining({
        amount: '125300',
        recipientAddress: expect.stringMatching(/^node-address-/),
      }),
    ])
    expect(fake.walletLabels(started.steps[0]!.txid!)).toEqual({
      action: 'top-up',
      origin: 'lightning',
    })
    // The node lists it only once confirmed; until then it still counts as the node's.
    expect((await service.balances(SCOPE)).assets[0]).toMatchObject({ onNode: SATS(125_300) })

    await tick()
    expect(node.moves).toEqual([])

    mine(started.steps[0]!.txid)
    setFunds(125_300)
    expect(stepsOf(await tick())).toEqual(['top-up done', 'open sent'])
    expect(node.moves).toEqual([
      expect.objectContaining({ amount: SATS(100_000), announce: true, kind: 'open-channel' }),
    ])

    openChannelNow()
    await tick()
    expect(await operation()).toMatchObject({
      channelId: node.channels[0]!.id,
      status: 'done',
    })
  })

  test('an asset’s channel is private; its fees reach the node before the asset does', async () => {
    const { fake, mine, node, service, setFunds, tick } = await setup()
    const started = await service.operations.openChannel(SCOPE, {
      amount: SATS(50),
      assetId: ISSUED,
      operationId: 'open-1',
    })

    expect(stepsOf(started)).toEqual(['top-up sent', 'top-up waiting', 'open waiting'])

    mine(started.steps[0]!.txid)
    setFunds(5_000)

    const second = await tick()

    expect(stepsOf(second)).toEqual(['top-up done', 'top-up sent', 'open waiting'])
    expect(fake.walletSends()).toEqual([
      expect.objectContaining({ amount: '5000', assetId: NATIVE }),
      expect.objectContaining({ amount: '50', assetId: ISSUED }),
    ])

    mine(second!.steps[1]!.txid)
    setFunds(5_000, { issued: 50 })
    expect(stepsOf(await tick())).toEqual(['top-up done', 'top-up done', 'open sent'])
    expect(node.moves).toEqual([
      expect.objectContaining({ announce: false, kind: 'open-channel', providerAssetId: ISSUED }),
    ])
  })

  test('a repeated id opens once', async () => {
    const { node, service, setFunds } = await setup()
    const input = { amount: SATS(20_000), assetId: NATIVE, operationId: 'open-1' }

    setFunds(100_000)
    await Promise.all([
      service.operations.openChannel(SCOPE, input),
      service.operations.openChannel(SCOPE, input),
    ])

    expect(node.moves).toHaveLength(1)
  })

  test('a first step that moved nothing rejects and leaves no operation', async () => {
    const { fake, node, operation, service } = await setup()
    const open = (operationId: string) =>
      service.operations.openChannel(SCOPE, {
        amount: SATS(20_000),
        assetId: NATIVE,
        operationId,
      })

    fake.failNext('wallet:send', new Error('Insufficient funds'))
    expect(await rejectionOf(open('a'))).toMatchObject({ message: 'Insufficient funds' })

    node.swapService = null
    expect(isLightningError(await rejectionOf(open('b')), 'not-found')).toBe(true)
    expect(await operation()).toBeUndefined()
    expect(fake.walletSends()).toEqual([])
  })

  test('money still confirming on the node makes it wait, not fail', async () => {
    const { node, operation, service, setFunds, tick } = await setup()

    setFunds(100_000)
    for (const output of node.funds.outputs) output.confirmed = false
    await service.operations.openChannel(SCOPE, {
      amount: SATS(20_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })
    expect(stepsOf(await operation())).toEqual(['open waiting'])

    // Its 20,000 and its fee are spoken for while it waits; the reserve serves both.
    expect(
      await service.operations.planOpenChannel(SCOPE, { amount: SATS(1_000), assetId: NATIVE }),
    ).toMatchObject({ free: SATS(100_000 - 20_000 - 300 - RESERVE - 300) })

    setFunds(100_000)
    expect(stepsOf(await tick())).toEqual(['open sent'])
  })
})

describe('never sends twice', () => {
  test('a top-up signed before the app died goes out again as the same transaction', async () => {
    const { fake, launch, service } = await setup()

    // The network never answered; whether it has the transaction is unknown.
    fake.failNext('wallet:broadcast', new FakeBroadcastFailure())

    const started = await service.operations.openChannel(SCOPE, {
      amount: SATS(100_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })
    const signed = started.steps[0]!.txid

    expect(stepsOf(started)).toEqual(['top-up waiting', 'open waiting'])
    expect(signed).not.toBeNull()

    const relaunched = await launch()

    expect(stepsOf(await relaunched.operation())).toEqual(['top-up sent', 'open waiting'])
    expect(fake.walletSends().map(({ txid }) => txid)).toEqual([signed!])
    expect(fake.calls.filter(name => name === 'wallet:send')).toHaveLength(1)
  })

  test('an opening whose answer was lost is found on the node after a restart', async () => {
    const { fake, launch, node, service, setFunds } = await setup()

    setFunds(100_000)
    node.channels.push(fakeChannel({ id: 'older', ours: SATS(5) }))
    fake.failNext('openChannel:answer', lost())

    const started = await service.operations.openChannel(SCOPE, {
      amount: SATS(20_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })

    expect(stepsOf(started)).toEqual(['open waiting'])

    const relaunched = await launch()

    expect(await relaunched.operation()).toMatchObject({
      channelId: node.channels[1]!.id,
      steps: [{ status: 'sent', txid: node.moves[0]!.txid }],
    })
    expect(node.moves).toHaveLength(1)
  })

  test('a withdrawal whose answer was lost is found by its transaction', async () => {
    const { fake, node, operation, service, setFunds, tick } = await setup()

    setFunds(100_000)
    // Another of the node's transactions, there before.
    node.transactions.push({
      blockHeight: 90,
      inputs: [{ index: 0, txid: 'funds-100000' }],
      outputs: [{ amount: SATS(10_000), index: 0, isFee: false }],
      txid: 'before',
    })
    fake.failNext('withdraw:answer', lost())
    await service.operations.withdraw(SCOPE, {
      amount: SATS(10_000),
      assetId: NATIVE,
      operationId: 'w-1',
    })
    await tick()

    expect((await operation())?.steps).toEqual([
      expect.objectContaining({ status: 'sent', txid: node.moves[0]!.txid }),
    ])
    expect(node.moves).toHaveLength(1)
  })

  test('a withdrawal outdates the wallet balance when it goes out and when it confirms', async () => {
    const { node, operation, outdated, service, setFunds, tick } = await setup()

    setFunds(100_000)
    await service.operations.withdraw(SCOPE, {
      amount: SATS(10_000),
      assetId: NATIVE,
      operationId: 'w-1',
    })
    expect(outdated).toEqual([SCOPE])

    await tick()
    expect(outdated).toHaveLength(1)

    node.transactions = node.transactions.map(sent => ({ ...sent, blockHeight: 101 }))
    await tick()
    expect(await operation()).toMatchObject({ status: 'done' })
    expect(outdated).toEqual([SCOPE, SCOPE])
  })

  test('a call the node never got stops the operation; trying again sends it once', async () => {
    const { clock, fake, node, operation, service, setFunds, tick } = await setup()

    setFunds(100_000)
    fake.failNext('withdraw', lost())
    await service.operations.withdraw(SCOPE, {
      amount: SATS(10_000),
      assetId: NATIVE,
      operationId: 'w-1',
    })
    await tick()
    // No trace yet, but it may still show up.
    expect(await operation()).toMatchObject({ status: 'running' })
    expect(node.moves).toEqual([])

    clock.advance(3 * 60_000)
    await tick()
    expect(await operation()).toMatchObject({ status: 'stopped', stopCode: 'transport' })

    await service.operations.retry(SCOPE, 'w-1')
    expect(node.moves).toHaveLength(1)
    expect(await operation()).toMatchObject({ status: 'running', stopCode: null })
  })
})

describe('a stopped opening', () => {
  async function stopped() {
    const context = await setup()

    const { steps } = await context.service.operations.openChannel(SCOPE, {
      amount: SATS(100_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })

    context.mine(steps[0]!.txid)
    context.setFunds(125_300)
    context.fake.failNext('openChannel', new LightningError('provider', 'Peer rejected.'))
    await context.tick()

    return context
  }

  test('keeps its reason, and opens when tried again', async () => {
    const { isWaiting, node, operation, service } = await stopped()

    expect(await operation()).toMatchObject({ status: 'stopped', stopCode: 'provider' })
    expect(stepsOf(await operation())).toEqual(['top-up done', 'open failed'])
    expect(isWaiting()).toBe(false)

    expect(stepsOf(await service.operations.retry(SCOPE, 'open-1'))).toEqual([
      'top-up done',
      'open sent',
    ])
    expect(node.moves).toHaveLength(1)
  })

  test('gives its money back to the wallet, less the fee', async () => {
    const { fake, mine, node, operation, service, tick } = await stopped()

    const returning = await service.operations.returnToWallet(SCOPE, 'open-1')

    expect(stepsOf(returning)).toEqual(['top-up done', 'open failed', 'withdraw sent'])
    expect(node.moves).toEqual([
      expect.objectContaining({
        address: expect.stringMatching(/^wallet-address-/),
        amount: SATS(100_000),
        kind: 'withdraw',
      }),
    ])
    expect(fake.walletLabels(returning.steps[2]!.txid!)?.action).toBe('withdraw')

    mine()
    await tick()
    expect((await operation())?.status).toBe('done')
  })
})

describe('closing a channel', () => {
  async function withChannel(providerAssetId = FAKE_PROVIDER_NATIVE) {
    const context = await setup()

    context.setFunds(RESERVE)
    context.node.channels = [
      fakeChannel({
        fundingOutput: 2,
        fundingTxid: 'funding',
        id: 'c1',
        ours: SATS(30_000),
        providerAssetId,
      }),
    ]

    return context
  }
  /** The close confirms: the node has its money, the channel is over. */
  const settleClose = (
    { node }: Awaited<ReturnType<typeof setup>>,
    txid: string,
    sats: number,
    providerAssetId = FAKE_PROVIDER_NATIVE,
  ) => {
    const output: NodeFunds['outputs'][number] = {
      amount: SATS(sats),
      confirmed: true,
      providerAssetId,
      reserved: false,
      txid,
    }

    node.channels[0]!.state = 'closed'
    node.funds.outputs.push(output)
    node.utxos.push({
      address: null,
      amount: output.amount,
      blockHeight: 100,
      confirmations: null,
      providerAssetId,
      reserved: false,
      status: 'confirmed',
      txid,
      vout: 0,
    })
  }

  test('leaves the money on the node when asked to', async () => {
    const context = await withChannel()
    const { node, operation, service, tick } = context

    const closing = await service.operations.closeChannel(SCOPE, {
      channelId: 'c1',
      operationId: 'close-1',
      toWallet: false,
    })

    expect(stepsOf(closing)).toEqual(['close sent'])
    settleClose(context, closing.steps[0]!.txid!, 29_710)
    await tick()
    expect((await operation())?.status).toBe('done')
    expect(node.moves).toEqual([])
  })

  test('then moves what came back to the wallet, across a restart, keeping the reserve', async () => {
    const context = await withChannel()
    const { launch, mine, node, service } = context

    const closing = await service.operations.closeChannel(SCOPE, {
      channelId: 'c1',
      operationId: 'close-1',
      toWallet: true,
    })

    expect(stepsOf(closing)).toEqual(['close sent', 'withdraw waiting'])
    settleClose(context, closing.steps[0]!.txid!, 29_710)

    const relaunched = await launch()

    expect(stepsOf(await relaunched.operation())).toEqual(['close done', 'withdraw sent'])
    expect(node.moves).toEqual([
      expect.objectContaining({ amount: SATS(29_710 - 260), kind: 'withdraw' }),
    ])

    mine()
    await relaunched.tick()
    expect((await relaunched.operation())?.status).toBe('done')
  })

  test('an asset’s money goes to the wallet, which first sends the node what its fee lacks', async () => {
    const context = await withChannel(ISSUED)
    const { fake, mine, node, service, setFunds, tick } = context

    expect(await service.operations.inspectClose(SCOPE, 'c1')).toMatchObject({ nativeTopUp: null })
    setFunds(369)
    expect(await service.operations.inspectClose(SCOPE, 'c1')).toMatchObject({
      nativeTopUp: SATS(4_631),
    })

    const closing = await service.operations.closeChannel(SCOPE, {
      channelId: 'c1',
      operationId: 'close-1',
      toWallet: true,
    })

    expect(stepsOf(closing)).toEqual(['close sent', 'top-up waiting', 'withdraw waiting'])
    settleClose(context, closing.steps[0]!.txid!, 30_000, ISSUED)

    const topped = await tick()

    expect(stepsOf(topped)).toEqual(['close done', 'top-up sent', 'withdraw waiting'])
    expect(fake.walletSends()).toEqual([
      expect.objectContaining({ amount: '4631', assetId: NATIVE }),
    ])

    mine(topped!.steps[1]!.txid)
    setFunds(5_000, { issued: 30_000 })
    expect(stepsOf(await tick())).toEqual(['close done', 'top-up done', 'withdraw sent'])
    expect(node.moves).toEqual([
      expect.objectContaining({ amount: SATS(30_000), kind: 'send-asset' }),
    ])
  })

  test('a channel closing already cannot be closed again', async () => {
    const { node, operation, service } = await withChannel()

    node.channels[0]!.state = 'closing'

    const refused = await rejectionOf(
      service.operations.closeChannel(SCOPE, {
        channelId: 'c1',
        operationId: 'close-1',
        toWallet: true,
      }),
    )

    expect(isLightningError(refused, 'invalid-state')).toBe(true)
    expect(await operation()).toBeUndefined()
  })
})

describe('single moves', () => {
  test('a withdrawal takes no more than is free; all of it leaves the reserve to the node', async () => {
    const { node, service, setFunds } = await setup()

    setFunds(50_000)
    node.channels = [fakeChannel({ id: 'c1' })]

    expect(
      await service.operations.inspectWithdraw(SCOPE, { amount: { all: true }, assetId: NATIVE }),
    ).toEqual({
      assetId: NATIVE,
      available: SATS(50_000),
      fee: SATS(260),
      nativeTopUp: null,
      free: SATS(50_000 - RESERVE - 260),
      reserve: SATS(RESERVE),
    })
    expect(
      isLightningError(
        await rejectionOf(
          service.operations.withdraw(SCOPE, {
            amount: SATS(24_800),
            assetId: NATIVE,
            operationId: 'w-1',
          }),
        ),
        'invalid-state',
      ),
    ).toBe(true)

    await service.operations.withdraw(SCOPE, {
      amount: { all: true },
      assetId: NATIVE,
      operationId: 'w-2',
    })
    expect(node.moves).toEqual([expect.objectContaining({ amount: { all: true } })])
  })

  test('all of the wallet goes with its send-all, the native asset only', async () => {
    const { fake, service } = await setup()

    expect(
      await service.operations.topUp(SCOPE, {
        amount: { all: true },
        assetId: NATIVE,
        operationId: 't-1',
      }),
    ).toMatchObject({ amount: SATS(70_000), kind: 'top-up' })
    expect(fake.walletSends()).toEqual([expect.objectContaining({ sendAll: true })])

    const issued = await rejectionOf(
      service.operations.topUp(SCOPE, {
        amount: { all: true },
        assetId: ISSUED,
        operationId: 't-2',
      }),
    )

    expect(isLightningError(issued, 'invalid-request')).toBe(true)
  })
})

describe('around the operations', () => {
  test('an opening is one activity row in place of its transactions', async () => {
    const { fake, node, service, setFunds } = await setup()

    setFunds(100_000)

    const { steps } = await service.operations.openChannel(SCOPE, {
      amount: SATS(20_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })
    const txid = steps[0]!.txid!

    node.transactions.push({ blockHeight: null, inputs: [], outputs: [], txid })
    node.assetTransactions.push({
      amounts: [{ amount: SATS(1), providerAssetId: FAKE_PROVIDER_NATIVE }],
      blockHeight: null,
      fee: '0',
      outputs: [],
      time: null,
      txid,
    })
    fake.walletActivity.push({ changes: [], fee: '1', timestamp: 5, txid: 'other' })
    fake.walletActivity.push({ changes: [], fee: '1', timestamp: 4, txid })

    expect(
      (await service.activity(SCOPE, null)).items.map(item =>
        item.source === 'wallet' ? item.entry.txid : item.item.kind,
      ),
    ).toEqual(['operation', 'other'])
  })

  test('nothing moves while suspended; resume() carries on', async () => {
    const { isWaiting, mine, node, operation, service, setFunds, tick } = await setup()

    const { steps } = await service.operations.openChannel(SCOPE, {
      amount: SATS(20_000),
      assetId: NATIVE,
      operationId: 'open-1',
    })

    service.suspend()
    expect(isWaiting()).toBe(false)
    mine(steps[0]!.txid)
    setFunds(100_000)
    expect(node.moves).toEqual([])

    await tick()
    expect(node.moves).toHaveLength(1)
    expect((await operation())?.status).toBe('running')
  })
})
