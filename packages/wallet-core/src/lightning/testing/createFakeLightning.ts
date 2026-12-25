import type { AccountGroupId } from '../../accounts/account-registry/model/identifiers'
import type { ActivityEntry } from '../../wallet/types'
import type {
  LightningChainAdapter,
  LightningWalletSide,
  LightningWalletTransfer,
} from '../chainAdapter'
import {
  type AllFunds,
  type DecodedRequest,
  type FaucetClaim,
  LIGHTNING_LABEL_ORIGIN,
  type LightningFaucet,
  type LightningNode,
  type LightningProviderClient,
  type LightningScope,
  type Msat,
  type NodeFeeRate,
  type NodeFunds,
  type NodeOnchainFees,
  type PaymentResult,
  type ProviderAsset,
  type ProviderAssetTransaction,
  type ProviderChannel,
  type ProviderClosedChannel,
  type ProviderInvoice,
  type ProviderNodeTransaction,
  type ProviderPayInput,
  type ProviderPayment,
  type ProviderNativeAsset,
  type ProviderPhase,
  type ProviderUtxo,
  serviceNodeDerivation,
  type SwapService,
} from '../contract'
import { LightningError } from '../errors'

/** The wallet's id of the fake chain's native asset. */
export const FAKE_NATIVE_ASSET_ID = 'aa'.repeat(32)
/** An issued asset: the fake chain names it as the provider does. */
export const FAKE_ISSUED_ASSET_ID = 'bb'.repeat(32)
/** The provider's id of the native asset. */
export const FAKE_PROVIDER_NATIVE = 'native'
export const FAKE_NETWORK = 'fake-regtest'
/** What the fake client reports as its nodes' derivation: one secret per scope, at index 0. */
const FAKE_NODE_DERIVATION = serviceNodeDerivation(0)
/** The node secret the fake client derives from an account mnemonic. */
export const fakeNodeSecret = (accountMnemonic: string): string => `node-secret(${accountMnemonic})`

type FakeNodeState = {
  providerNodeId: string
  secret: string
  /** What the registry stores; a stopped node wakes to `starting` on an active read. */
  phase: ProviderPhase
  lnNodeId: string
  network: string
  /** The node's chain tip (`info`). */
  blockHeight: number
  fees: NodeOnchainFees | null
  funds: NodeFunds
  channels: ProviderChannel[]
  invoices: ProviderInvoice[]
  payments: ProviderPayment[]
  closedChannels: ProviderClosedChannel[]
  aliases: Record<string, string>
  swapService: SwapService | null
  /** Price pairs: an asset (`to`) payable with another (`from`), the first pair per `to` first. */
  pairs: { to: string; from: string }[]
  emergencyReserve: Msat | null
  utxos: ProviderUtxo[]
  transactions: ProviderNodeTransaction[]
  assetTransactions: ProviderAssetTransaction[]
  /** Per provider asset id; an asset without an entry has a disabled faucet. */
  faucets: Record<string, LightningFaucet>
  /** On-chain sends and channel opens, in order. */
  moves: FakeNodeMove[]
  /** Peers connected, in order. */
  peers: string[]
}

export type FakeNodeMove =
  | {
      kind: 'withdraw'
      address: string
      amount: Msat | AllFunds
      feeRate: NodeFeeRate | undefined
      txid: string
    }
  | { kind: 'send-asset'; address: string; providerAssetId: string; amount: Msat; txid: string }
  | {
      kind: 'open-channel'
      peerId: string
      providerAssetId: string
      amount: Msat
      announce: boolean
      txid: string
    }

/** A transaction the fake wallet broadcast. */
export type FakeWalletSend = LightningWalletTransfer & { scope: LightningScope; txid: string }

/** A node's channel, normal and empty but for `fields`. */
export const fakeChannel = (
  fields: Partial<ProviderChannel> & Pick<ProviderChannel, 'id'>,
): ProviderChannel => ({
  feeBase: null,
  feePpm: null,
  fundingOutput: null,
  fundingTxid: null,
  isPrivate: null,
  isSettled: false,
  opener: 'local',
  ourReserve: null,
  ours: '0',
  peerConnected: true,
  peerId: '02swap',
  providerAssetId: FAKE_PROVIDER_NATIVE,
  providerState: 'CHANNELD_NORMAL',
  receivable: '0',
  shortChannelId: null,
  spendable: '0',
  state: 'normal',
  total: null,
  ...fields,
})

/** A wallet send failing at broadcast: the transaction may have gone out. */
export class FakeBroadcastFailure extends Error {
  constructor() {
    super('Connection reset during broadcast.')
    this.name = 'FakeBroadcastFailure'
  }
}

/**
 * The fake's BOLT12 requests: `lno1<anything>` an offer, `lni1<anything>` an invoice; a trailing
 * `-<msat>` fixes the amount.
 */
const FAKE_BOLT12 = /^ln([oi])1[^-]*(?:-(\d+))?$/

/** The fake's asset invoices: `wrapped:<provider asset id>:<bolt11>`. */
export const fakeWrapped = (providerAssetId: string, bolt11: string) =>
  `wrapped:${providerAssetId}:${bolt11}`

function readFakeWrapped(wrapped: string): { providerAssetId: string; bolt11: string } {
  const [, providerAssetId = '', ...bolt11] = wrapped.split(':')

  return { bolt11: bolt11.join(':'), providerAssetId }
}

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, reject, resolve }
}

/**
 * How the next `pay` answers: as given, a rejection, or held until the test settles it. `failed`
 * answers as ember does: the node lists the payment failed and the call rejects with `provider`.
 */
export type FakePayBehaviour =
  | { kind: 'complete' }
  | { kind: 'failed' }
  | { kind: 'reject'; error: unknown }
  /** `started` resolves once the node has the payment. */
  | { kind: 'hold'; settle: Deferred<PaymentResult>; started: Deferred<void> }

/** The account mnemonic the fake client derives a scope's node secret from. */
type FakeMnemonicOf = (scope: LightningScope) => string

const defaultMnemonicOf: FakeMnemonicOf = scope => `mnemonic(${scope.accountGroupId})`

/**
 * The Lightning ports in memory, for tests: nodes keyed by their derived secret, stored and live
 * phases, channels, funds, invoices and payments, and failures injected per call. `calls` records
 * every port call in order.
 */
export function createFakeLightning({
  invoicePrefix = 'lnfake',
  network = FAKE_NETWORK,
}: {
  /** The BOLT11 prefix of the invoices the nodes create and decode. */
  invoicePrefix?: string
  /** The network every node reports. */
  network?: string
} = {}) {
  const bolt11Of = (paymentHash: string) => `${invoicePrefix}1${paymentHash}`
  const hashOf = (bolt11: string) =>
    bolt11.startsWith(`${invoicePrefix}1`) ? bolt11.slice(invoicePrefix.length + 1) : null
  const nodes = new Map<string, FakeNodeState>()
  const calls: string[] = []
  const failures = new Map<string, unknown[]>()
  /** The client's own store: the attached node per scope. */
  const attached = new Map<string, { accountGroupId: AccountGroupId; providerNodeId: string }>()
  const payBehaviours: FakePayBehaviour[] = []
  /** Calls held at their start until the test opens the gate. */
  const gates = new Map<string, Deferred<void>[]>()
  /** Signed transactions by their hex, broadcast or not. */
  const walletSigned = new Map<string, FakeWalletSend>()
  /** The transactions the network has, by txid. */
  const walletSends = new Map<string, FakeWalletSend>()
  const walletLabels = new Map<string, { origin: string; action: string }>()
  const walletActivity: ActivityEntry[] = []
  /** How many wallet entries a page of its activity holds. */
  const walletPage = { size: Number.POSITIVE_INFINITY }
  let nextNode = 1
  let nextTxid = 1
  let nextAddress = 1
  let openConnections = 0

  const call = (name: string): void => {
    calls.push(name)

    const queued = failures.get(name)

    if (queued?.length) throw queued.shift()
  }

  const nodeBySecret = (secret: string) => [...nodes.values()].find(node => node.secret === secret)

  const scopeKey = ({ accountGroupId, chainId }: LightningScope) => `${accountGroupId}::${chainId}`

  const nodeById = (providerNodeId: string): FakeNodeState => {
    const node = nodes.get(providerNodeId)

    if (!node) throw new LightningError('not-found', 'No such node.')

    return node
  }

  /** The scope's attached node; `not-enabled` before an attach, `not-found` once it is gone. */
  const attachedNode = (scope: LightningScope): FakeNodeState => {
    const known = attached.get(scopeKey(scope))

    if (!known) throw new LightningError('not-enabled', 'Never attached.')

    return nodeById(known.providerNodeId)
  }

  const register = (secret: string, requestedNetwork: string): FakeNodeState => {
    call(`register:${JSON.stringify(requestedNetwork)}`)

    const providerNodeId = `node-${nextNode++}`
    const node: FakeNodeState = {
      channels: [],
      funds: { feeBalance: '0', outputs: [] },
      aliases: {},
      assetTransactions: [],
      blockHeight: 100,
      closedChannels: [],
      emergencyReserve: null,
      faucets: {},
      fees: null,
      invoices: [],
      lnNodeId: `02${providerNodeId}`,
      moves: [],
      network,
      pairs: [],
      payments: [],
      peers: [],
      swapService: { address: 'swap.example:9735', nodeId: '02swap' },
      transactions: [],
      utxos: [],
      phase: 'starting',
      providerNodeId,
      secret,
    }

    nodes.set(providerNodeId, node)

    return node
  }

  const recover = (scope: LightningScope, mnemonicOf: FakeMnemonicOf) => {
    const secret = fakeNodeSecret(mnemonicOf(scope))

    call('recover')

    return { node: nodeBySecret(secret), secret }
  }

  const remember = (scope: LightningScope, providerNodeId: string) => {
    attached.set(scopeKey(scope), { accountGroupId: scope.accountGroupId, providerNodeId })
  }

  /**
   * The provider's client serving the chains in `chainIds`, with `mnemonicOf` as each account's
   * secret.
   */
  const client = ({
    chainIds,
    mnemonicOf = defaultMnemonicOf,
  }: {
    chainIds: readonly string[]
    mnemonicOf?: FakeMnemonicOf
  }): LightningProviderClient => ({
    async attach(scope) {
      const { node, secret } = recover(scope, mnemonicOf)
      const providerNodeId = (node ?? register(secret, '')).providerNodeId

      remember(scope, providerNodeId)

      return { created: !node, derivation: FAKE_NODE_DERIVATION, providerNodeId }
    },

    async connect(scope, native) {
      call('connect')

      const { providerNodeId } = attachedNode(scope)

      openConnections += 1

      return connection(providerNodeId, native)
    },

    custody: 'service',

    async forgetAccount(accountGroupId) {
      for (const [key, known] of [...attached]) {
        if (known.accountGroupId === accountGroupId) attached.delete(key)
      }
    },

    provider: 'fake',

    readAssetInvoice(text, native) {
      if (!text.startsWith('wrapped:')) return null

      const { bolt11, providerAssetId } = readFakeWrapped(text)
      const paymentHash = hashOf(bolt11)

      if (!paymentHash) return { invalid: 'bad-invoice' }

      return {
        invoice: {
          amountMsat: '1000',
          asset: native.matches(providerAssetId) ? native.id : providerAssetId,
          bolt11,
          paymentHash,
        },
      }
    },

    // As ember's: a node already gone (a re-create that failed after the delete) is registered.
    async recreate(scope) {
      const { node, secret } = recover(scope, mnemonicOf)

      if (node) {
        call('delete')
        nodes.delete(node.providerNodeId)
      }

      const { providerNodeId } = register(secret, '')

      remember(scope, providerNodeId)

      return { providerNodeId }
    },

    serves: chainId => chainIds.includes(chainId),

    async summary(scope) {
      call('summary')

      return { phase: attachedNode(scope).phase }
    },
  })

  const connection = (providerNodeId: string, native: ProviderNativeAsset): LightningNode => {
    let closed = false
    const live = () => {
      if (closed) throw new Error('The connection is closed.')

      return nodeById(providerNodeId)
    }
    const running = (name: string) => {
      call(name)

      const node = live()

      if (node.phase !== 'running')
        throw new LightningError('unavailable', 'Node did not wake up in time.')

      return node
    }
    /** `running`, then held while the test keeps a gate for `name` closed. */
    const entered = async (name: string) => {
      const node = running(name)
      const gate = gates.get(name)?.shift()

      if (gate) await gate.promise

      return node
    }
    const txid = () => `tx-${nextTxid++}`

    return {
      async phase() {
        call('phase')

        const node = live()

        if (node.phase === 'stopped') node.phase = 'starting'

        return node.phase as Exclude<ProviderPhase, 'stopped'>
      },
      async info() {
        const node = running('info')

        return {
          activeChannels: node.channels.filter(channel => channel.state === 'normal').length,
          addresses: [],
          alias: null,
          blockHeight: node.blockHeight,
          color: '000000',
          connectString: node.lnNodeId,
          feesCollected: '0',
          id: node.lnNodeId,
          inactiveChannels: 0,
          network: node.network,
          peers: node.peers.length,
          pendingChannels: node.channels.filter(channel => channel.state === 'opening').length,
          version: 'fake',
        }
      },
      async assets(): Promise<ProviderAsset[]> {
        running('assets')

        return [
          {
            isNative: true,
            name: 'Fake Coin',
            precision: 8,
            price: null,
            providerAssetId: native.id,
            symbol: 'FAKE',
          },
          {
            isNative: false,
            name: 'Token',
            precision: 0,
            price: { feeBase: '0', fromProviderAssetId: native.id, ratePpm: '1000000' },
            providerAssetId: FAKE_ISSUED_ASSET_ID,
            symbol: 'TKN',
          },
        ]
      },
      async funds() {
        return running('funds').funds
      },
      async channels() {
        return running('channels').channels
      },
      async createInvoice(input) {
        const node = running('createInvoice')
        const paymentHash = String(node.invoices.length + 1).padStart(64, '0')
        const bolt11 = bolt11Of(paymentHash)
        const invoice: ProviderInvoice = {
          amount: input.amount,
          bolt11,
          bolt12: null,
          createdAt: 1_000,
          description: input.description,
          expiresAt: null,
          label: input.label,
          paidAt: null,
          paymentHash,
          preimage: null,
          providerAssetId: input.providerAssetId,
          received: null,
          status: 'unpaid',
          wrapped:
            input.providerAssetId === native.id ? null : fakeWrapped(input.providerAssetId, bolt11),
        }

        node.invoices.push(invoice)

        return invoice
      },
      async invoices(input) {
        const node = running('invoices')

        return node.invoices.filter(
          invoice => !input?.paymentHash || invoice.paymentHash === input.paymentHash,
        )
      },
      async decode(request): Promise<DecodedRequest> {
        running('decode')

        const bolt12 = FAKE_BOLT12.exec(request)

        if (bolt12) {
          return {
            amount: bolt12[2] ?? null,
            description: 'fake offer',
            issuer: 'fake issuer',
            kind: 'bolt12',
            what: bolt12[1] === 'o' ? 'offer' : 'invoice',
          }
        }

        const paymentHash = hashOf(request)

        if (!paymentHash || !/^[0-9a-f]{64}$/.test(paymentHash)) {
          throw new LightningError('invalid-request', 'Not a BOLT11.')
        }

        return {
          amount: '1000',
          description: null,
          expiresAt: null,
          kind: 'bolt11',
          payee: '02payee',
          paymentHash,
        }
      },
      async pay(input: ProviderPayInput) {
        const node = running(`pay:${input.kind}`)
        const behaviour = payBehaviours.shift() ?? { kind: 'complete' }
        const payable =
          input.kind === 'bolt11'
            ? { amount: input.amount ?? '1000', bolt11: input.request, providerAssetId: native.id }
            : input.kind === 'bolt12'
              ? {
                  amount: input.amount ?? FAKE_BOLT12.exec(input.request)?.[2] ?? '1000',
                  bolt11: null,
                  providerAssetId: native.id,
                }
              : input.payable.kind === 'bolt11'
                ? {
                    amount: input.payable.amount,
                    bolt11: input.payable.request,
                    providerAssetId: native.id,
                  }
                : { amount: '1000', ...readFakeWrapped(input.payable.wrapped) }
        // A BOLT12 invoice is paid as is; an offer's payment fetches one, numbered per payment.
        const bolt12 =
          input.kind !== 'bolt12'
            ? null
            : input.request.startsWith('lni1')
              ? input.request
              : `lni1fetched${node.payments.length + 1}`
        const paymentHash =
          payable.bolt11 === null
            ? String(node.payments.length + 1).padStart(64, 'c')
            : (hashOf(payable.bolt11) ?? payable.bolt11)

        if (behaviour.kind === 'reject') throw behaviour.error
        if (behaviour.kind === 'hold') {
          behaviour.started.resolve()

          return behaviour.settle.promise
        }

        const complete = behaviour.kind === 'complete'

        node.payments.push({
          amount: payable.amount,
          bolt11: payable.bolt11,
          bolt12,
          completedAt: complete ? 2_000 : null,
          createdAt: 2_000,
          description: null,
          destination: '02payee',
          fee: complete ? '1' : null,
          parts: 1,
          paymentHash,
          preimage: complete ? 'ff'.repeat(32) : null,
          providerAssetId: payable.providerAssetId,
          sent: null,
          status: complete ? 'complete' : 'failed',
        })

        // ember: xpay answers only a success; a routing failure is a gRPC `Unknown`.
        if (!complete) throw new LightningError('provider', 'Other: failed to find a route')

        return { fee: '1', paymentHash, preimage: 'ff'.repeat(32), status: 'complete' }
      },
      async quote({ fromProviderAssetId, payable }) {
        const node = running('quote')
        const to =
          payable.kind === 'bolt11' ? native.id : readFakeWrapped(payable.wrapped).providerAssetId
        const amount = payable.kind === 'bolt11' ? payable.amount : '1000'
        const pair = node.pairs.find(
          candidate =>
            candidate.to === to &&
            (fromProviderAssetId === null || candidate.from === fromProviderAssetId),
        )

        if (!pair) throw new LightningError('not-found', 'No price pair.')

        return {
          feeBase: '0',
          fromProviderAssetId: pair.from,
          ratePpm: '1000000',
          tiers: [{ fromAmount: amount, name: 'medium', ratePpm: '1000000' }],
        }
      },
      async emergencyReserve() {
        return running('emergencyReserve').emergencyReserve
      },
      async onchainFees() {
        return running('onchainFees').fees
      },
      estimateChannel: ({ amount }) => ({ canReceive: amount, canSend: amount }),
      async newAddress() {
        running('newAddress')

        return `node-address-${nextAddress++}`
      },
      async newAssetAddress() {
        running('newAssetAddress')

        return `asset-address-${nextAddress++}`
      },
      async withdraw({ address, amount, feeRate }) {
        const node = await entered('withdraw')
        const move = { address, amount, feeRate, kind: 'withdraw' as const, txid: txid() }

        node.moves.push(move)
        // The node lists its own transaction at once, spending its outputs.
        node.transactions.push({
          blockHeight: null,
          inputs: node.utxos.map(({ txid: spent, vout }) => ({ index: vout, txid: spent })),
          outputs: typeof amount === 'string' ? [{ amount, index: 0, isFee: false }] : [],
          txid: move.txid,
        })

        if (address.startsWith('asset-address-') && typeof amount === 'string') {
          node.assetTransactions.push({
            amounts: [],
            blockHeight: null,
            fee: '0',
            outputs: [{ address, amount, providerAssetId: native.id }],
            time: null,
            txid: move.txid,
          })
        }

        // Sent, but the answer gets lost on the way back.
        call('withdraw:answer')

        return { txid: move.txid }
      },
      async sendAsset({ address, amount, providerAssetId }) {
        const node = await entered('sendAsset')
        const move = { address, amount, kind: 'send-asset' as const, providerAssetId, txid: txid() }

        node.moves.push(move)
        node.assetTransactions.push({
          amounts: [],
          blockHeight: null,
          fee: '0',
          outputs: [{ address, amount, providerAssetId }],
          time: null,
          txid: move.txid,
        })

        return { txid: move.txid }
      },
      async utxos() {
        return running('utxos').utxos
      },
      async transactions() {
        return running('transactions').transactions
      },
      async assetTransactions() {
        return running('assetTransactions').assetTransactions
      },
      async swapService() {
        return running('swapService').swapService
      },
      async connectPeer({ nodeId }) {
        running('connectPeer').peers.push(nodeId)
      },
      async openChannel({ amount, announce, peerId, providerAssetId }) {
        const node = await entered('openChannel')

        if (!node.peers.includes(peerId)) {
          throw new LightningError('invalid-state', 'Peer not connected.')
        }

        const move = {
          amount,
          announce,
          kind: 'open-channel' as const,
          peerId,
          providerAssetId,
          txid: txid(),
        }

        const channelId = `channel-${move.txid}`

        node.moves.push(move)
        node.channels.push(
          fakeChannel({
            fundingOutput: 0,
            fundingTxid: move.txid,
            id: channelId,
            ours: amount,
            peerId,
            providerAssetId,
            state: 'opening',
          }),
        )

        // Opened, but the answer gets lost on the way back.
        call('openChannel:answer')

        return { channelId, txid: move.txid }
      },
      async closeChannel(channelId) {
        const node = running('closeChannel')
        const channel = node.channels.find(candidate => candidate.id === channelId)

        if (!channel) throw new LightningError('not-found', 'No such channel.')

        channel.state = 'closing'
        channel.isSettled = true

        return { closeType: 'mutual' as const, txids: [txid()] }
      },
      async closedChannels() {
        return running('closedChannels').closedChannels
      },
      async staticBackup() {
        const node = running('staticBackup')

        return node.channels.map(channel => `scb-${channel.id}`)
      },
      async emergencyRecoverData() {
        const node = running('emergencyRecoverData')

        return `emergency-${node.channels.length}`
      },
      async nodeAlias(nodeId) {
        return running('nodeAlias').aliases[nodeId] ?? null
      },
      // A signature is `zbase(<node id>:<message>)`, so a check recovers the node id from it.
      async signMessage(message) {
        const node = running('signMessage')

        return `zbase(${node.lnNodeId}:${message})`
      },
      async checkMessage({ message, pubkey, signature }) {
        const node = running('checkMessage')
        const signed = /^zbase\(([^:]+):(.*)\)$/s.exec(signature)
        const signer = signed?.[1] ?? ''
        const known = signer === node.lnNodeId || node.aliases[signer] !== undefined

        return {
          pubkey: signer,
          verified:
            signed !== null &&
            signed[2] === message &&
            (pubkey === null ? known : pubkey === signer),
        }
      },
      async routes(input) {
        running('routes')

        return {
          probabilityPpm: 900_000,
          routes: [
            {
              amount: input.amount,
              finalCltv: input.finalCltv,
              path: [
                {
                  amount: input.amount,
                  delay: input.finalCltv,
                  nodeId: input.destination,
                  shortChannelIdDir: '1x1x1/0',
                },
              ],
              probabilityPpm: 900_000,
            },
          ],
        }
      },
      async faucet(providerAssetId) {
        const node = running('faucet')

        return (
          node.faucets[providerAssetId] ?? {
            amount: '0',
            balance: null,
            enabled: false,
            intervalSecs: 0,
            nextClaimAt: null,
            unlimited: false,
          }
        )
      },
      async claimFaucet(providerAssetId): Promise<FaucetClaim> {
        const node = running('claimFaucet')
        const faucet = node.faucets[providerAssetId]

        if (!faucet?.enabled) throw new LightningError('not-found', 'No faucet for this asset.')

        if (faucet.nextClaimAt !== null) {
          throw new LightningError('invalid-state', 'Already claimed.')
        }

        const nextClaimAt = faucet.unlimited ? null : 1_000_000
        const claim = {
          address: `node-address-${nextAddress++}`,
          amount: faucet.amount,
          nextClaimAt,
          txid: txid(),
        }

        faucet.nextClaimAt = nextClaimAt

        return claim
      },
      async payments(input) {
        const node = running('payments')

        return node.payments.filter(
          payment => !input?.paymentHash || payment.paymentHash === input.paymentHash,
        )
      },
      close() {
        if (closed) return

        closed = true
        openConnections -= 1
        calls.push(`close:${providerNodeId}`)
      },
    }
  }

  /** The account wallet's side: signed sends, labels, one page of activity. */
  const wallet: LightningWalletSide<'bitcoin'> = {
    async inspectSend(_scope, { amount, assetId, recipientAddress, sendAll }) {
      calls.push('wallet:inspectSend')

      return {
        // Send-all: the fake wallet holds this much after the fee.
        amount: sendAll ? '70000' : amount,
        assetId,
        quotes: [
          {
            amount,
            details: { feeRateSatPerKvb: 100, targetBlocks: 2 },
            family: 'bitcoin',
            fee: '30',
            speed: 'fast',
          },
        ],
        recipient: { address: recipientAddress, details: {}, family: 'bitcoin' },
      }
    },
    async send({ accountGroupId, chain }, input, onSigned) {
      call('wallet:send')

      const signed = { hex: `signed-${nextTxid}`, txid: `wallet-tx-${nextTxid++}` }

      walletSigned.set(signed.hex, {
        ...input,
        scope: { accountGroupId, chainId: chain.id },
        txid: signed.txid,
      })
      await onSigned(signed)
      call('wallet:broadcast')
      walletSends.set(signed.txid, walletSigned.get(signed.hex)!)

      return { txid: signed.txid }
    },
    // The network takes a transaction once, however often it is broadcast.
    async broadcast(_scope, { hex, txid }) {
      call('wallet:broadcast')
      walletSends.set(txid, walletSigned.get(hex)!)

      return { txid }
    },
    sendMayHaveBroadcast: error => error instanceof FakeBroadcastFailure,
    async receiveAddress() {
      call('wallet:receiveAddress')

      return `wallet-address-${nextAddress++}`
    },
    async label(_chain, txid, action) {
      call('wallet:label')
      walletLabels.set(txid, { action, origin: LIGHTNING_LABEL_ORIGIN })
    },
    knownTxids: async () => new Set(walletActivity.map(entry => entry.txid)),
    async activityPage(_scope, cursor, assetId) {
      const offset = cursor === null ? 0 : Number(cursor)
      const matching = walletActivity.filter(
        entry => assetId === null || entry.changes.some(change => change.assetId === assetId),
      )
      const end = offset + walletPage.size

      return {
        items: matching.slice(offset, end).map(entry => {
          const label = walletLabels.get(entry.txid)

          return label ? { ...entry, label } : entry
        }),
        isScanned: true,
        nextCursor: end < matching.length ? String(end) : null,
      }
    },
  }

  const fake = {
    calls,
    client,
    /**
     * A family's chain parts of Lightning on every chain: the network the nodes report, the native
     * asset `FAKE_NATIVE_ASSET_ID` (the provider's `FAKE_PROVIDER_NATIVE`), addresses starting
     * with `addr`.
     */
    adapter({
      isTestNetwork = true,
    }: { isTestNetwork?: boolean } = {}): LightningChainAdapter<'bitcoin'> {
      return {
        assetIds: () => ({
          native: FAKE_NATIVE_ASSET_ID,
          providerNative: {
            id: FAKE_PROVIDER_NATIVE,
            matches: providerAssetId => providerAssetId === FAKE_PROVIDER_NATIVE,
          },
          toProvider: assetId =>
            assetId === FAKE_NATIVE_ASSET_ID ? FAKE_PROVIDER_NATIVE : assetId,
          toWallet: providerAssetId =>
            providerAssetId === FAKE_PROVIDER_NATIVE ? FAKE_NATIVE_ASSET_ID : providerAssetId,
        }),
        network: () => ({
          blockIntervalSecs: 60,
          expectedNetwork: network,
          invoicePrefix,
          isTestNetwork,
        }),
        sendInput: {
          readAddress: async (_scope, text) =>
            text.startsWith('addr') ? { address: text, status: 'valid' } : { status: 'invalid' },
          uriSchemes: ['fake'],
        },
        toBaseUnits(amount) {
          if (BigInt(amount) % 1000n !== 0n) {
            throw new LightningError('invalid-request', 'Not whole base units.')
          }

          return (BigInt(amount) / 1000n).toString()
        },
        wallet,
      }
    },
    /** The transactions the wallet broadcast, in order. */
    walletSends: () => [...walletSends.values()],
    /** The wallet's labels by txid. */
    walletLabels: (txid: string) => walletLabels.get(txid),
    /** Wallet transactions its activity lists, newest first; labels apply. */
    walletActivity,
    /** Pages of the wallet's activity hold `size` entries (default: one page). */
    walletPage,
    /** Holds the next call named `name` at its start; `open` lets it run on. */
    hold(name: string): { open: () => void } {
      const gate = deferred<void>()

      gates.set(name, [...(gates.get(name) ?? []), gate])

      return { open: () => gate.resolve() }
    },
    /** The node registered for `accountMnemonic`, if any. */
    nodeOf: (accountMnemonic: string) => nodeBySecret(fakeNodeSecret(accountMnemonic)),
    nodeCount: () => nodes.size,
    nodes: () => [...nodes.values()],
    openConnections: () => openConnections,
    /** The next call named `name` rejects with `error`. */
    failNext(name: string, error: unknown) {
      failures.set(name, [...(failures.get(name) ?? []), error])
    },
    nextPay(behaviour: FakePayBehaviour) {
      payBehaviours.push(behaviour)
    },
    deferred,
  }

  return fake
}
