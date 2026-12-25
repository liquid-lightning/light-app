import { describe, expect, test } from 'bun:test'

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'

import type { ProviderNativeAsset } from '../../contract'
import { isLightningError, type LightningError } from '../../errors'
import { connectEmberNode, readEmberNodePhase } from './createEmberNode'
import {
  createStubEmberNative,
  emberError,
  STUB_ENDPOINT_DATA,
  StubChannelState,
  StubDecodedKind,
  StubInvoiceStatus,
  StubNodePhase,
  StubNotedAssetKind,
  StubOutputStatus,
  StubPaymentStatus,
  stubDevice,
} from './testing/createStubEmberNative'
import { readWrappedAssetInvoice } from './wrappedAssetInvoice'

const connection = { device: stubDevice('one'), url: STUB_ENDPOINT_DATA.url }
const ASSET = 'cc'.repeat(32)
/** The native asset's own id, which older asset plugin builds report instead of its name. */
const NATIVE_OWN_ID = 'ee'.repeat(32)
const NATIVE: ProviderNativeAsset = {
  id: 'native',
  matches: id => id === 'native' || id.toLowerCase() === NATIVE_OWN_ID,
}
const HASH_NATIVE = '11'.repeat(32)
const HASH_ASSET = '22'.repeat(32)

type StubNodeInput = NonNullable<Parameters<typeof createStubEmberNative>[0]>['node']

async function connect(node: StubNodeInput) {
  const stub = createStubEmberNative({ node })
  const connected = await connectEmberNode(stub.native, connection, NATIVE)

  return { node: connected, state: stub.state, stub }
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }

  throw new Error('Expected a rejection')
}

const peerChannel = (state: StubChannelState, extra: Record<string, unknown> = {}) => ({
  channelId: `channel-${state}`,
  htlcCount: 0,
  opener: 0,
  peerConnected: true,
  peerId: 'peer',
  receivableMsat: 2000n,
  spendableMsat: 1000n,
  state,
  status: [],
  toUsMsat: 1500n,
  ...extra,
})

describe('ember nodes', () => {
  test('channels carry msat strings and the provider asset, the native one when none', async () => {
    const { node } = await connect({
      listPeerChannels: async () => [
        peerChannel(StubChannelState.ChanneldNormal),
        peerChannel(StubChannelState.Openingd, {
          asset: ASSET,
          receivableMsat: undefined,
          spendableMsat: undefined,
          toUsMsat: undefined,
          totalMsat: 18_446_744_073_709_551_615n,
        }),
      ],
    })

    const [native, asset] = await node.channels()

    expect(native).toMatchObject({
      feeBase: null,
      feePpm: null,
      opener: 'local',
      ourReserve: null,
      ours: '1500',
      providerAssetId: 'native',
      receivable: '2000',
      spendable: '1000',
      total: null,
    })
    expect(asset).toMatchObject({
      ours: '0',
      providerAssetId: ASSET,
      total: '18446744073709551615',
    })
  })

  test('a channel carries our reserve and routing fees when the node reports them', async () => {
    const { node } = await connect({
      listPeerChannels: async () => [
        peerChannel(StubChannelState.ChanneldNormal, {
          feeBaseMsat: 1000n,
          feeProportionalMillionths: 10,
          ourReserveMsat: 546_000n,
        }),
      ],
    })

    expect((await node.channels())[0]).toMatchObject({
      feeBase: '1000',
      feePpm: 10,
      ourReserve: '546000',
    })
  })

  test('a cooperatively closed channel is settled at once and closed in a block; a unilateral one only once its outputs unlock', async () => {
    const agreed = 'CLOSINGD_SIGEXCHANGE:We agreed on a closing fee of 288 satoshi for tx:aa'
    const states = async (state: StubChannelState, status: string[]) => {
      const { node } = await connect({
        listPeerChannels: async () => [peerChannel(state, { status })],
      })
      const [channel] = await node.channels()

      return [channel?.state, channel?.isSettled]
    }

    expect(await states(StubChannelState.ClosingdComplete, [agreed])).toEqual(['closing', true])
    expect(
      await states(StubChannelState.Onchain, [agreed, 'ONCHAIN:Tracking mutual close transaction']),
    ).toEqual(['closed', true])
    expect(
      await states(StubChannelState.Onchain, ['ONCHAIN:Tracking our own unilateral close']),
    ).toEqual(['closing', false])
    expect(
      await states(StubChannelState.Onchain, [
        'ONCHAIN:Tracking our own unilateral close',
        'ONCHAIN:All outputs resolved: waiting 99 more blocks before forgetting channel',
      ]),
    ).toEqual(['closed', false])
  })

  test('the connect string is the id at the first announced address, else the id alone', async () => {
    const info = (addresses: string[]) => async () => ({
      addresses,
      alias: '',
      blockheight: 1,
      color: '00',
      feesCollectedMsat: 0n,
      id: '02node',
      network: 'regtest',
      numActiveChannels: 0,
      numInactiveChannels: 0,
      numPeers: 0,
      numPendingChannels: 0,
      version: 'v',
    })
    const announced = await connect({ getInfo: info(['203.0.113.7:9735', 'node.example:9735']) })
    const unannounced = await connect({ getInfo: info([]) })

    expect(await announced.node.info()).toMatchObject({
      addresses: ['203.0.113.7:9735', 'node.example:9735'],
      connectString: '02node@203.0.113.7:9735',
    })
    expect((await unannounced.node.info()).connectString).toBe('02node')
  })

  test('active phases: deleting stays distinct, a stopped answer is unknown', async () => {
    const phases: [StubNodePhase, string][] = [
      [StubNodePhase.Provisioning, 'starting'],
      [StubNodePhase.Running, 'running'],
      [StubNodePhase.Failed, 'failed'],
      [StubNodePhase.Deleting, 'deleting'],
      [StubNodePhase.Unspecified, 'unknown'],
      [StubNodePhase.Stopped, 'unknown'],
    ]

    for (const [phase, expected] of phases) {
      const { node } = await connect({ nodePhase: async () => phase })

      expect(await node.phase()).toBe(expected as never)
    }
  })

  test('summary reads the stored phase without waking, and closes its connection', async () => {
    const calls: string[] = []
    const stub = createStubEmberNative({
      node: {
        nodePhase: async () => {
          calls.push('nodePhase')

          return StubNodePhase.Provisioning
        },
        nodeSummary: async () => {
          calls.push('nodeSummary')

          return { createdAt: '', nodeId: 'node-1', phase: StubNodePhase.Stopped }
        },
      },
    })

    const summary = await readEmberNodePhase(stub.native, connection)

    expect(summary).toEqual({ phase: 'stopped' })
    expect(calls).toEqual(['nodeSummary'])
    expect(stub.state.destroyed).toBe(1)
  })

  test('summary rejects not-found when ember lists no node', async () => {
    const stub = createStubEmberNative({ node: { nodeSummary: async () => undefined } })

    const error = await rejection(readEmberNodePhase(stub.native, connection))

    expect(isLightningError(error, 'not-found')).toBe(true)
    expect(stub.state.destroyed).toBe(1)
  })

  test('passes the native error through as the cause of its contract code', async () => {
    const native = emberError('Unauthenticated', 'certificate rejected')
    const { node } = await connect({
      getInfo: async () => {
        throw native
      },
    })

    const error = await rejection(node.info())

    expect(isLightningError(error, 'credentials')).toBe(true)
    expect((error as LightningError).cause).toBe(native)
  })

  test('invoices, newest first, take their asset from the assetchan/invoice records', async () => {
    const kinds: unknown[] = []
    const { node } = await connect({
      datastoreAssets: async (kind: StubNotedAssetKind) => {
        kinds.push(kind)

        return [{ asset: ASSET, paymentHash: HASH_ASSET }]
      },
      listInvoices: async () => [
        {
          amountMsat: 5000n,
          bolt11: 'lnbcrt-native',
          createdIndex: 1n,
          expiresAt: 1_700_000_000n,
          label: 'a',
          paymentHash: HASH_NATIVE,
          status: StubInvoiceStatus.Unpaid,
        },
        {
          amountMsat: 7000n,
          amountReceivedMsat: 7000n,
          bolt11: 'lnbcrt-asset',
          createdIndex: 2n,
          expiresAt: 1_700_000_000n,
          label: 'b',
          paidAt: 1_600_000_000n,
          paymentHash: HASH_ASSET,
          status: StubInvoiceStatus.Paid,
        },
        // BOLT12: no BOLT11 to show.
        {
          createdIndex: 3n,
          expiresAt: 0n,
          label: 'c',
          paymentHash: '33'.repeat(32),
          status: StubInvoiceStatus.Unpaid,
        },
      ],
    })

    const [asset, native, ...rest] = await node.invoices()

    expect(kinds).toEqual([StubNotedAssetKind.Invoice])
    expect(rest).toEqual([])
    expect(native).toMatchObject({
      expiresAt: 1_700_000_000_000,
      providerAssetId: 'native',
      status: 'unpaid',
      wrapped: null,
    })
    // Only the creation answer carries the wrapper the payer scans (light-app).
    expect(asset).toMatchObject({
      paidAt: 1_600_000_000_000,
      providerAssetId: ASSET,
      received: '7000',
      status: 'paid',
      wrapped: null,
    })
  })

  test('payments take their asset from the assetchan/pay records', async () => {
    const { node } = await connect({
      datastoreAssets: async (kind: StubNotedAssetKind) =>
        kind === StubNotedAssetKind.Pay ? [{ asset: ASSET, paymentHash: HASH_ASSET }] : [],
      listPays: async () => [
        {
          amountMsat: 1000n,
          amountSentMsat: 1003n,
          createdAt: 1_600_000_000n,
          parts: 2n,
          paymentHash: HASH_NATIVE,
          status: StubPaymentStatus.Complete,
        },
        {
          amountMsat: 2000n,
          amountSentMsat: 2005n,
          createdAt: 1_600_000_001n,
          paymentHash: HASH_ASSET,
          status: StubPaymentStatus.Pending,
        },
      ],
    })

    const [native, asset] = await node.payments()

    expect(native).toMatchObject({
      amount: '1000',
      createdAt: 1_600_000_000_000,
      fee: '3',
      parts: 2,
      providerAssetId: 'native',
      sent: '1003',
      status: 'complete',
    })
    // Not completed: no fee.
    expect(asset).toMatchObject({
      amount: '2000',
      fee: null,
      providerAssetId: ASSET,
      status: 'pending',
    })
  })

  test('a BOLT11 paid with xpay completes with the hash of its preimage', async () => {
    const preimage = 'ab'.repeat(32)
    const { node } = await connect({
      xpay: async () => ({
        amountMsat: 10_000n,
        amountSentMsat: 10_012n,
        failedParts: 0n,
        paymentPreimage: preimage,
        successfulParts: 1n,
      }),
    })

    expect(await node.pay({ kind: 'bolt11', request: 'lnbcrt1' })).toEqual({
      fee: '12',
      paymentHash: bytesToHex(sha256(hexToBytes(preimage))),
      preimage,
      status: 'complete',
    })
  })

  test('a BOLT11 paid with an asset is wrapped as an asset invoice in the native asset', async () => {
    const paid: unknown[] = []
    const { node } = await connect({
      payAssetInvoice: async (wrapped: string, tier?: string, fromAsset?: string) => {
        paid.push(readWrappedAssetInvoice(wrapped, NATIVE.id), tier, fromAsset)

        return { paymentPreimage: '', status: 'pending' }
      },
    })

    const result = await node.pay({
      fromProviderAssetId: ASSET,
      kind: 'asset',
      payable: {
        amount: '18446744073709551615',
        kind: 'bolt11',
        paymentHash: HASH_NATIVE,
        request: 'lnbcrt1',
      },
    })

    expect(result).toEqual({ paymentHash: HASH_NATIVE, status: 'pending' })
    expect(paid).toEqual([
      {
        invoice: {
          amountMsat: '18446744073709551615',
          asset: 'native',
          bolt11: 'lnbcrt1',
          paymentHash: HASH_NATIVE,
        },
      },
      undefined,
      ASSET,
    ])
  })

  test('decode reads a valid BOLT12 offer or invoice; anything else not a valid BOLT11 is invalid-request', async () => {
    const answers = [
      { kind: StubDecodedKind.Bolt12Offer, valid: true },
      { kind: StubDecodedKind.Bolt12Invoice, valid: true },
      { kind: StubDecodedKind.Bolt12Offer, valid: false },
      { kind: StubDecodedKind.Bolt12InvoiceRequest, valid: true },
      { kind: StubDecodedKind.Rune, valid: true },
    ]
    const { node } = await connect({ decode: async () => answers.shift() })

    expect(await node.decode('lno1')).toMatchObject({ kind: 'bolt12', what: 'offer' })
    expect(await node.decode('lni1')).toMatchObject({ kind: 'bolt12', what: 'invoice' })

    for (const request of ['lno1', 'lnr1', 'rune']) {
      expect(isLightningError(await rejection(node.decode(request)), 'invalid-request')).toBe(true)
    }
  })

  test('a BOLT12 offer is paid with xpay, the amount given when it has none', async () => {
    const preimage = 'cd'.repeat(32)
    const xpaid: unknown[] = []
    const { node } = await connect({
      xpay: async (input: unknown) => {
        xpaid.push(input)

        return {
          amountMsat: 5_000n,
          amountSentMsat: 5_001n,
          failedParts: 0n,
          paymentPreimage: preimage,
          successfulParts: 1n,
        }
      },
    })

    expect(await node.pay({ amount: '5000', kind: 'bolt12', request: 'lno1offer' })).toEqual({
      fee: '1',
      paymentHash: bytesToHex(sha256(hexToBytes(preimage))),
      preimage,
      status: 'complete',
    })
    expect(xpaid).toMatchObject([{ amountMsat: 5_000n, invstring: 'lno1offer' }])
  })

  test('funds: unspent node outputs and asset-wallet assets; its native funds, by name or id, are the fee balance', async () => {
    const { node } = await connect({
      assetBalances: async () => ({ assetWalletLbtcMsat: 4_000_000n, balances: [] }),
      listAssetUtxos: async () => [
        {
          address: 'a',
          amountMsat: 4_000_000n,
          asset: 'native',
          confirmations: 3,
          txid: 't1',
          vout: 0,
        },
        { address: 'b', amountMsat: 9000n, asset: ASSET, confirmations: 0, txid: 't2', vout: 1 },
        // Older asset plugin builds report the native asset by its own id.
        {
          address: 'c',
          amountMsat: 5000n,
          asset: NATIVE_OWN_ID.toUpperCase(),
          confirmations: 1,
          txid: 't3',
          vout: 0,
        },
      ],
      listFunds: async () => ({
        channels: [],
        outputs: [
          {
            amountMsat: 1000n,
            output: 0,
            reserved: false,
            status: StubOutputStatus.Confirmed,
            txid: 'o1',
          },
          {
            amountMsat: 2000n,
            output: 1,
            reserved: true,
            status: StubOutputStatus.Unconfirmed,
            txid: 'o2',
          },
          {
            amountMsat: 3000n,
            output: 2,
            reserved: false,
            status: StubOutputStatus.Spent,
            txid: 'o3',
          },
        ],
      }),
    })

    expect(await node.funds()).toEqual({
      feeBalance: '4000000',
      outputs: [
        { amount: '1000', confirmed: true, providerAssetId: 'native', reserved: false, txid: 'o1' },
        { amount: '2000', confirmed: false, providerAssetId: 'native', reserved: true, txid: 'o2' },
        { amount: '9000', confirmed: false, providerAssetId: ASSET, reserved: false, txid: 't2' },
      ],
    })
  })

  test('without fee estimates, opens and withdraws at the floor it quotes', async () => {
    const rates: unknown[] = []
    let perkb: { floor: number; opening?: number } = { floor: 100 }
    const { node } = await connect({
      feerates: async () => ({ perkb }),
      fundChannel: async (...args: unknown[]) => {
        rates.push(args.at(-1))

        return { channelId: 'c1', outnum: 0, txid: 'tx1' }
      },
      withdraw: async (...args: unknown[]) => {
        rates.push(args.at(-1))

        return { txid: 'tx2' }
      },
    })
    const move = async () => {
      await node.openChannel({
        amount: '250000000',
        announce: false,
        peerId: 'swap',
        providerAssetId: 'native',
      })
      await node.withdraw({ address: 'ex1q', amount: '1000000', feeRate: 'normal' })
      await node.withdraw({ address: 'ex1q', amount: '1000000' })
    }

    await move()
    expect(rates).toEqual(['100perkb', '100perkb', '100perkb'])

    rates.length = 0
    perkb = { floor: 100, opening: 150 }
    await move()
    expect(rates).toEqual([undefined, 'normal', undefined])
  })

  test('opens native channels with fund_channel in sat, assets dual-funded', async () => {
    const calls: unknown[] = []
    const { node } = await connect({
      feerates: async () => ({ perkb: { floor: 100, opening: 100 } }),
      fundChannel: async (...args: unknown[]) => {
        calls.push(['fund', ...args])

        return { channelId: 'c1', outnum: 0, txid: 'tx1' }
      },
      openAssetChannel: async (...args: unknown[]) => {
        calls.push(['asset', ...args])

        return { channelId: 'c2', txid: 'tx2' }
      },
    })

    await node.openChannel({
      amount: '250000000',
      announce: true,
      peerId: 'swap',
      providerAssetId: 'native',
    })
    await node.openChannel({
      amount: '5000',
      announce: false,
      peerId: 'swap',
      providerAssetId: ASSET,
    })

    expect(calls).toEqual([
      [
        'fund',
        'swap',
        expect.objectContaining({ inner: { sat: 250_000n }, tag: 'Sat' }),
        true,
        undefined,
        undefined,
      ],
      ['asset', 'swap', ASSET, 5000n, undefined, false, true],
    ])
  })

  test('connects to the swap service split as host and port', async () => {
    const calls: unknown[] = []
    const { node } = await connect({
      connectPeer: async (...args: unknown[]) => {
        calls.push(args)

        return {}
      },
    })

    await node.connectPeer({ address: 'cln-swap.ns.svc:19735', nodeId: 'swap' })
    await node.connectPeer({ address: null, nodeId: 'swap' })

    expect(calls).toEqual([
      ['swap', 'cln-swap.ns.svc', 19735],
      ['swap', undefined, undefined],
    ])
  })

  test('close releases the native node', async () => {
    const { node, state } = await connect({})

    node.close()

    expect(state.destroyed).toBe(1)
  })
})
