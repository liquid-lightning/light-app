import type { ActivityEntry, SendTransferInput } from '../../accounts/types'
import type { ChainRecord } from '../../chains/ChainRecord'
import {
  type AccountSecretAccess,
  type AllFunds,
  type ChainGroupLightning,
  type DecodedRequest,
  type FaucetClaim,
  LIGHTNING_LABEL_ORIGIN,
  type LightningFaucet,
  type LightningNode,
  type LightningNodeProvider,
  type LightningRegistrar,
  type LightningScope,
  type LightningWalletSide,
  type Msat,
  type NodeCredentials,
  type NodeFeeRate,
  type NodeFunds,
  type PaymentResult,
  type ProviderAsset,
  type ProviderAssetTransaction,
  type ProviderChannel,
  type ProviderClosedChannel,
  type ProviderEndpoint,
  type ProviderInvoice,
  type ProviderNodeTransaction,
  type ProviderPayInput,
  type ProviderPayment,
  type ProviderPhase,
  type ProviderUtxo,
  type SwapService,
} from '../contract'
import { LightningError } from '../errors'

export const FAKE_NATIVE_RAW_ASSET_ID = 'aa'.repeat(32)
export const FAKE_ISSUED_RAW_ASSET_ID = 'bb'.repeat(32)
export const FAKE_NETWORK = 'fake-regtest'
/** The node secret the fake registrar derives from an account mnemonic. */
export const fakeNodeSecret = (accountMnemonic: string): string => `node-secret(${accountMnemonic})`

type FakeNodeState = {
  providerNodeId: string
  secret: string
  /** What the registry stores; a stopped node wakes to `starting` on an active read. */
  phase: ProviderPhase
  lnNodeId: string
  network: string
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
      minConf: number | undefined
      feeRate: NodeFeeRate | undefined
      txid: string
    }

/** A send from the fake wallet, keyed as the wallet keys them (per scope). */
export type FakeWalletSend = SendTransferInput & { scope: LightningScope; txid: string }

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

type FakeCredentialsData = { providerNodeId: string; serial: number }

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

/**
 * Both Lightning ports in memory, for tests: nodes keyed by their derived secret, stored and live
 * phases, channels, funds, invoices and payments, and failures injected per call. `calls` records
 * every port call in order.
 */
export function createFakeLightning({
  endpoint = { data: { url: 'fake://one' }, id: 'endpoint-1', provider: 'fake' },
  invoicePrefix = 'lnfake',
  network = FAKE_NETWORK,
}: {
  endpoint?: ProviderEndpoint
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
  /** Credentials serials the provider no longer accepts. */
  const rejectedSerials = new Set<number>()
  const payBehaviours: FakePayBehaviour[] = []
  /** Calls held at their start until the test opens the gate. */
  const gates = new Map<string, Deferred<void>[]>()
  const walletSends = new Map<string, FakeWalletSend>()
  const walletLabels = new Map<string, { origin: string; action: string }>()
  const walletActivity: ActivityEntry[] = []
  let nextNode = 1
  let nextTxid = 1
  let nextAddress = 1
  let nextSerial = 1
  let openConnections = 0
  let currentEndpoint = endpoint

  const call = (name: string): void => {
    calls.push(name)

    const queued = failures.get(name)

    if (queued?.length) throw queued.shift()
  }

  const nodeBySecret = (secret: string) => [...nodes.values()].find(node => node.secret === secret)

  const credentialsFor = (providerNodeId: string): NodeCredentials => ({
    data: { providerNodeId, serial: nextSerial++ } satisfies FakeCredentialsData,
    expiresAt: null,
    provider: 'fake',
  })

  const authorised = (credentials: NodeCredentials): FakeNodeState => {
    const data = credentials.data as FakeCredentialsData
    const node = nodes.get(data.providerNodeId)

    if (rejectedSerials.has(data.serial)) {
      throw new LightningError('credentials', 'Device certificate rejected.')
    }

    if (!node) throw new LightningError('not-found', 'No such node.')

    return node
  }

  const register = (secret: string, requestedNetwork: string): FakeNodeState => {
    call(`register:${JSON.stringify(requestedNetwork)}`)

    const providerNodeId = `node-${nextNode++}`
    const node: FakeNodeState = {
      channels: [],
      funds: { feeBalance: '0', outputs: [] },
      aliases: {},
      assetTransactions: [],
      closedChannels: [],
      emergencyReserve: null,
      faucets: {},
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

  const secretOf = (account: AccountSecretAccess) =>
    account(async mnemonic => fakeNodeSecret(mnemonic))

  const recover = async (account: AccountSecretAccess, endpointUsed: ProviderEndpoint) => {
    const secret = await secretOf(account)

    call('recover')

    if (endpointUsed.id !== currentEndpoint.id)
      throw new LightningError('transport', 'Old endpoint.')

    return { node: nodeBySecret(secret), secret }
  }

  const registrar: LightningRegistrar = {
    custody: 'service',
    derivation: { index: 0, scheme: 'bip85', words: 24 },
    provider: 'fake',

    async attach({ account, endpoint: endpointUsed }) {
      const { node, secret } = await recover(account, endpointUsed)

      if (node)
        return {
          created: false,
          credentials: credentialsFor(node.providerNodeId),
          providerNodeId: node.providerNodeId,
        }

      const created = register(secret, '')

      return {
        created: true,
        credentials: credentialsFor(created.providerNodeId),
        providerNodeId: created.providerNodeId,
      }
    },

    async renew({ account, endpoint: endpointUsed }) {
      const { node } = await recover(account, endpointUsed)

      if (!node) throw new LightningError('not-found', 'No node for this key.')

      return {
        credentials: credentialsFor(node.providerNodeId),
        providerNodeId: node.providerNodeId,
      }
    },

    // As ember's: a node already gone (a re-create that failed after the delete) is registered.
    async recreate({ account, endpoint: endpointUsed }) {
      const { node, secret } = await recover(account, endpointUsed)

      if (node) {
        call('delete')
        nodes.delete(node.providerNodeId)
      }

      const created = register(secret, '')

      return {
        credentials: credentialsFor(created.providerNodeId),
        providerNodeId: created.providerNodeId,
      }
    },
  }

  const connection = (providerNodeId: string, credentials: NodeCredentials): LightningNode => {
    let closed = false
    const live = () => {
      if (closed) throw new Error('The connection is closed.')

      return authorised(credentials)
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
          alias: null,
          blockHeight: 100,
          color: '000000',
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
            name: 'Liquid Bitcoin',
            precision: 8,
            price: null,
            providerAssetId: 'lbtc',
            symbol: 'L-BTC',
          },
          {
            isNative: false,
            name: 'Token',
            precision: 0,
            price: { feeBase: '0', fromProviderAssetId: 'lbtc', ratePpm: '1000000' },
            providerAssetId: FAKE_ISSUED_RAW_ASSET_ID,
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
            input.providerAssetId === 'lbtc' ? null : fakeWrapped(input.providerAssetId, bolt11),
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
            ? { amount: input.amount ?? '1000', bolt11: input.request, providerAssetId: 'lbtc' }
            : input.kind === 'bolt12'
              ? {
                  amount: input.amount ?? FAKE_BOLT12.exec(input.request)?.[2] ?? '1000',
                  bolt11: null,
                  providerAssetId: 'lbtc',
                }
              : input.payable.kind === 'bolt11'
                ? {
                    amount: input.payable.amount,
                    bolt11: input.payable.request,
                    providerAssetId: 'lbtc',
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
        const from = input.kind === 'asset' ? input.fromProviderAssetId : null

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
          swap:
            from !== null && from !== payable.providerAssetId
              ? { fromProviderAssetId: from, spent: payable.amount }
              : null,
        })

        // ember: xpay answers only a success; a routing failure is a gRPC `Unknown`.
        if (!complete) throw new LightningError('provider', 'Other: failed to find a route')

        return { fee: '1', paymentHash, preimage: 'ff'.repeat(32), status: 'complete' }
      },
      async quote({ fromProviderAssetId, payable }) {
        const node = running('quote')
        const to =
          payable.kind === 'bolt11' ? 'lbtc' : readFakeWrapped(payable.wrapped).providerAssetId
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

        return { txid: move.txid }
      },
      async sendAsset({ address, amount, providerAssetId }) {
        const node = await entered('sendAsset')
        const move = { address, amount, kind: 'send-asset' as const, providerAssetId, txid: txid() }

        node.moves.push(move)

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
      async openChannel({ amount, announce, feeRate, minConf, peerId, providerAssetId }) {
        const node = await entered('openChannel')

        if (!node.peers.includes(peerId)) {
          throw new LightningError('invalid-state', 'Peer not connected.')
        }

        const move = {
          amount,
          announce,
          feeRate,
          kind: 'open-channel' as const,
          minConf,
          peerId,
          providerAssetId,
          txid: txid(),
        }

        node.moves.push(move)

        return { channelId: `channel-${move.txid}`, txid: move.txid }
      },
      async closeChannel(channelId) {
        const node = running('closeChannel')
        const channel = node.channels.find(candidate => candidate.id === channelId)

        if (!channel) throw new LightningError('not-found', 'No such channel.')

        channel.state = 'closing'

        return { closeType: 'mutual' as const, txids: [txid()] }
      },
      async closedChannels() {
        return running('closedChannels').closedChannels
      },
      async nodeAlias(nodeId) {
        return running('nodeAlias').aliases[nodeId] ?? null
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

  const provider: LightningNodeProvider = {
    async connect({ credentials, endpoint: endpointUsed }) {
      call('connect')

      if (endpointUsed.id !== currentEndpoint.id) {
        throw new LightningError('transport', 'Old endpoint.')
      }

      const node = authorised(credentials)

      openConnections += 1

      return connection(node.providerNodeId, credentials)
    },
    async summary({ credentials }) {
      call('summary')

      return { phase: authorised(credentials).phase }
    },
  }

  /** The account wallet's side: keyed sends per scope, labels, one page of activity. */
  const wallet: LightningWalletSide = {
    async inspectSend(_scope, _chain, { amount, rawAssetId, recipientAddress }) {
      calls.push('wallet:inspectSend')

      return {
        amount,
        assetId: rawAssetId ?? FAKE_NATIVE_RAW_ASSET_ID,
        quotes: [{ amount, feeRateSatsPerKvb: 100, feeSats: '30', targetBlocks: 2 }],
        recipientAddress,
        recipientConfidential: false,
      }
    },
    async send(scope, _chain, input) {
      call('wallet:send')

      const key = `${scope.accountGroupId}::${scope.chainId}::${input.idempotencyKey}`
      const known = walletSends.get(key)

      if (known) return { txid: known.txid }

      const sent = { ...input, scope, txid: `wallet-tx-${nextTxid++}` }

      walletSends.set(key, sent)

      return { txid: sent.txid }
    },
    sendMayHaveBroadcast: error => error instanceof FakeBroadcastFailure,
    async receiveAddress() {
      call('wallet:receiveAddress')

      return `wallet-address-${nextAddress++}`
    },
    async label(txid, action) {
      call('wallet:label')
      walletLabels.set(txid, { action, origin: LIGHTNING_LABEL_ORIGIN })
    },
    async activityPage() {
      return {
        items: walletActivity.map(entry => {
          const label = walletLabels.get(entry.txid)

          return label ? { ...entry, label } : entry
        }),
        nextCursor: null,
      }
    },
  }

  const fake = {
    calls,
    /** The endpoint the provider serves now. */
    endpoint: () => currentEndpoint,
    provider,
    registrar,
    /** Lightning offered on the chains in `chainIds`, with `mnemonicOf` as each account's secret. */
    capability({
      chainIds,
      isTestNetwork = true,
      mnemonicOf = scope => `mnemonic(${scope.accountGroupId})`,
    }: {
      chainIds: readonly string[]
      isTestNetwork?: boolean
      mnemonicOf?: (scope: LightningScope) => string
    }): ChainGroupLightning {
      return {
        accountSecret: scope => run => run(mnemonicOf(scope)),
        assetIds: () => ({
          nativeRawAssetId: FAKE_NATIVE_RAW_ASSET_ID,
          toProvider: rawAssetId => (rawAssetId === FAKE_NATIVE_RAW_ASSET_ID ? 'lbtc' : rawAssetId),
          toRaw: providerAssetId =>
            providerAssetId === 'lbtc' ? FAKE_NATIVE_RAW_ASSET_ID : providerAssetId,
        }),
        network: (chain: ChainRecord) =>
          chainIds.includes(chain.id)
            ? { endpoint: currentEndpoint, expectedNetwork: network, isTestNetwork }
            : null,
        provider,
        async readPaymentInput(_scope, _chain, text, decode) {
          return { ...(await decode(text)), request: text }
        },
        registrar,
        toBaseUnits(amount) {
          if (BigInt(amount) % 1000n !== 0n) {
            throw new LightningError('invalid-request', 'Not whole base units.')
          }

          return (BigInt(amount) / 1000n).toString()
        },
        wallet,
      }
    },
    /** The wallet's sends, in order. */
    walletSends: () => [...walletSends.values()],
    /** The wallet's labels by txid. */
    walletLabels: (txid: string) => walletLabels.get(txid),
    /** Wallet transactions its activity lists, newest first; labels apply. */
    walletActivity,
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
    /** The provider stops accepting every credentials issued so far. */
    rejectIssuedCredentials() {
      for (let serial = 1; serial < nextSerial; serial += 1) rejectedSerials.add(serial)
    },
    /** A new deployment config (e.g. a new CA): old credentials and endpoint stop working. */
    rotateEndpoint(next: ProviderEndpoint) {
      currentEndpoint = next
      fake.rejectIssuedCredentials()
    },
    nextPay(behaviour: FakePayBehaviour) {
      payBehaviours.push(behaviour)
    },
    deferred,
  }

  return fake
}
