import type { ChainRecord } from '../../chains/ChainRecord'
import type {
  AccountSecretAccess,
  ChainGroupLightning,
  DecodedBolt11,
  LightningNode,
  LightningNodeProvider,
  LightningRegistrar,
  LightningScope,
  NodeCredentials,
  NodeFunds,
  PaymentResult,
  ProviderAsset,
  ProviderChannel,
  ProviderEndpoint,
  ProviderInvoice,
  ProviderPayInput,
  ProviderPayment,
  ProviderPhase,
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

/** How the next `pay` answers: as given, a rejection, or held until the test settles it. */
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
  let nextNode = 1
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
    calls.push(`register:${JSON.stringify(requestedNetwork)}`)

    const providerNodeId = `node-${nextNode++}`
    const node: FakeNodeState = {
      channels: [],
      funds: { feeBalance: '0', outputs: [] },
      invoices: [],
      lnNodeId: `02${providerNodeId}`,
      network,
      payments: [],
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

    async recreate({ account, credentials, endpoint: endpointUsed }) {
      const { secret } = await recover(account, endpointUsed)
      const lost = authorised(credentials)

      call('delete')
      nodes.delete(lost.providerNodeId)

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
          alias: null,
          blockHeight: 100,
          id: node.lnNodeId,
          network: node.network,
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
          wrapped: input.providerAssetId === 'lbtc' ? null : `wrapped(${bolt11})`,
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
      async decode(request): Promise<DecodedBolt11> {
        running('decode')

        const paymentHash = hashOf(request)

        if (!paymentHash || !/^[0-9a-f]{64}$/.test(paymentHash)) {
          throw new LightningError('invalid-request', 'Not a BOLT11.')
        }

        return { amount: '1000', description: null, expiresAt: null, payee: '02payee', paymentHash }
      },
      async pay(input: ProviderPayInput) {
        const node = running(`pay:${input.kind}`)
        const behaviour = payBehaviours.shift() ?? { kind: 'complete' }
        const paymentHash =
          input.kind === 'bolt11' ? (hashOf(input.request) ?? input.request) : input.wrapped

        if (behaviour.kind === 'reject') throw behaviour.error
        if (behaviour.kind === 'hold') {
          behaviour.started.resolve()

          return behaviour.settle.promise
        }

        const result: PaymentResult =
          behaviour.kind === 'complete'
            ? { fee: '1', paymentHash, preimage: 'ff'.repeat(32), status: 'complete' }
            : { code: 'payment-failed', paymentHash, status: 'failed' }

        node.payments.push({
          amount: input.kind === 'bolt11' ? (input.amount ?? '1000') : '1000',
          bolt11: input.kind === 'bolt11' ? input.request : null,
          completedAt: 2_000,
          createdAt: 2_000,
          description: null,
          destination: '02payee',
          fee: result.status === 'complete' ? result.fee : null,
          parts: 1,
          paymentHash,
          preimage: result.status === 'complete' ? result.preimage : null,
          providerAssetId: input.kind === 'bolt11' ? 'lbtc' : input.fromProviderAssetId,
          sent: null,
          status: result.status === 'complete' ? 'complete' : 'failed',
          swap: null,
        })

        return result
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

  const fake = {
    calls,
    /** The endpoint the provider serves now. */
    endpoint: () => currentEndpoint,
    provider,
    registrar,
    /** Lightning offered on the chains in `chainIds`, with `mnemonicOf` as each account's secret. */
    capability({
      chainIds,
      mnemonicOf = scope => `mnemonic(${scope.accountGroupId})`,
    }: {
      chainIds: readonly string[]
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
            ? { endpoint: currentEndpoint, expectedNetwork: network, isTestNetwork: true }
            : null,
        provider,
        async readPaymentInput(_scope, _chain, text, decode) {
          return { ...(await decode(text)), kind: 'bolt11', request: text }
        },
        registrar,
      }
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
