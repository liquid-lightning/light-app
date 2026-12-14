import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainGroupId, ChainRecord } from '../chains/ChainRecord'
import type { Clock, CryptoPort, Logger, WalletEvents } from '../ports'
import { sortLightningActivity } from './activityMerge'
import type {
  ChainGroupLightning,
  CreateInvoiceInput,
  LightningActivityItem,
  LightningAsset,
  LightningAssetIds,
  LightningAvailability,
  LightningBalances,
  LightningInvoice,
  LightningNetwork,
  LightningNode,
  LightningPaymentDetail,
  LightningScope,
  LightningStatus,
  NodeFunds,
  PaymentInput,
  PaymentResult,
  PayInput,
  ProviderChannel,
  ProviderInvoice,
  ProviderPayment,
  ProviderPhase,
  ProviderPayInput,
} from './contract'
import { isLightningError, LightningError } from './errors'
import type { LightningNodeRecord, LightningNodeRecords } from './nodeRecords'
import { createNodeSessions } from './nodeSessions'
import { createPendingPayments, type StartedPayment } from './pendingPayments'
import { assetReadiness, combinedReadiness } from './readiness'

/** `WalletCore.lightning`. Every operation needs an unlocked wallet. */
export type LightningService = {
  availability: (scope: LightningScope) => Promise<LightningAvailability>
  /** `passive` reads the stored phase and never wakes the node; `active` wakes it. */
  status: (scope: LightningScope, mode: 'passive' | 'active') => Promise<LightningStatus>
  /**
   * Attaches the account's existing node, or registers one only when the provider has none.
   * `restored` tells that a node existed. Emits `lightningChanged`.
   */
  enable: (scope: LightningScope) => Promise<{ restored: boolean; status: LightningStatus }>
  /**
   * Only from `failed: node-failed`: deletes the lost node and registers a new, empty one with the
   * same key. Emits `lightningChanged`.
   */
  recreateNode: (scope: LightningScope) => Promise<LightningStatus>
  /** The app went to the background: closes connections, except one with a payment in flight. */
  suspend: () => void

  assets: (scope: LightningScope) => Promise<LightningAsset[]>
  balances: (scope: LightningScope) => Promise<LightningBalances>

  parsePaymentInput: (scope: LightningScope, text: string) => Promise<PaymentInput>
  createInvoice: (scope: LightningScope, input: CreateInvoiceInput) => Promise<LightningInvoice>
  invoice: (scope: LightningScope, paymentHash: string) => Promise<LightningInvoice>
  /** Created invoices, every status, newest first. */
  invoices: (scope: LightningScope) => Promise<LightningInvoice[]>
  /**
   * Pays in the request's own asset. A key repeats its first payment. An unknown outcome is
   * `pending` (never `failed`); `payment` and `activity` resolve it from the node.
   */
  pay: (scope: LightningScope, input: PayInput) => Promise<PaymentResult>
  payment: (scope: LightningScope, paymentHash: string) => Promise<LightningPaymentDetail>
  /** Payments (pending first) and paid invoices, newest first; `mergeActivityPage` adds the wallet's. */
  activity: (scope: LightningScope) => Promise<LightningActivityItem[]>
}

export type LightningServiceDependencies = {
  chainGroups: readonly { id: ChainGroupId; lightning?: ChainGroupLightning }[]
  /** Every chain the wallet knows. Rejects while locked. */
  listChains: () => Promise<readonly ChainRecord[]>
  records: LightningNodeRecords
  clock: Clock
  crypto: Pick<CryptoPort, 'randomUUID'>
  events: WalletEvents
  logger: Logger
  /** The session's lock (and reset) announcement. */
  onLocked: (listener: () => void) => () => void
}

/** Credentials this close to expiry are renewed before use. */
const CREDENTIALS_RENEW_BEFORE_MS = 30 * 24 * 60 * 60 * 1000

type ScopeContext = {
  chain: ChainRecord
  capability: ChainGroupLightning
  network: LightningNetwork
}

export function createLightningService({
  chainGroups,
  clock,
  crypto,
  events,
  listChains,
  logger,
  onLocked,
  records,
}: LightningServiceDependencies): {
  service: LightningService
  /** Drops what Lightning keeps of a removed account group (records, connections, payments). */
  purgeAccount: (accountGroupId: AccountGroupId) => Promise<void>
} {
  const log = logger.child({ module: 'lightning' })
  const sessions = createNodeSessions()
  const pending = createPendingPayments()

  onLocked(() => sessions.release())

  /** The chain, its group's Lightning side if any, and the service for the chain if any. */
  const contextOf = async (
    scope: LightningScope,
  ): Promise<{
    chain: ChainRecord
    capability: ChainGroupLightning | null
    network: LightningNetwork | null
  }> => {
    const chain = (await listChains()).find(candidate => candidate.id === scope.chainId)

    if (!chain) throw new LightningError('not-available', `Unknown chain: ${scope.chainId}`)

    const capability = chainGroups.find(group => group.id === chain.chainGroupId)?.lightning ?? null

    return { capability, chain, network: capability?.network(chain) ?? null }
  }

  const requireContext = async (scope: LightningScope): Promise<ScopeContext> => {
    const { capability, chain, network } = await contextOf(scope)

    if (!capability || !network) {
      throw new LightningError('not-available', 'No Lightning service serves this chain.')
    }

    return { capability, chain, network }
  }

  const changed = (scope: LightningScope): void =>
    events.emit('lightningChanged', {
      accountGroupId: scope.accountGroupId,
      chainId: scope.chainId,
    })

  const renew = async (
    scope: LightningScope,
    { capability, chain, network }: ScopeContext,
  ): Promise<LightningNodeRecord> => {
    const renewed = await capability.registrar.renew({
      account: capability.accountSecret(scope, chain),
      endpoint: network.endpoint,
    })
    const record = await records.update(scope, current => ({
      ...current,
      credentials: renewed.credentials,
      endpointId: network.endpoint.id,
      lnNodeId: current.providerNodeId === renewed.providerNodeId ? current.lnNodeId : null,
      providerNodeId: renewed.providerNodeId,
    }))

    if (!record) throw new LightningError('not-enabled', 'Lightning is not on for this account.')

    sessions.drop(scope)

    return record
  }

  /** The scope's record, renewed first when its endpoint changed or its credentials expire soon. */
  const usableRecord = async (
    scope: LightningScope,
    context: ScopeContext,
  ): Promise<LightningNodeRecord> => {
    const record = await records.current(scope)

    if (!record) throw new LightningError('not-enabled', 'Lightning is not on for this account.')

    const { expiresAt } = record.credentials
    const expiresSoon = expiresAt !== null && expiresAt - clock.now() < CREDENTIALS_RENEW_BEFORE_MS

    return record.endpointId !== context.network.endpoint.id || expiresSoon
      ? renew(scope, context)
      : record
  }

  /** Runs `run` with the scope's record; rejected credentials are renewed once, then `run` reruns. */
  const withRecord = async <T>(
    scope: LightningScope,
    context: ScopeContext,
    run: (record: LightningNodeRecord) => Promise<T>,
  ): Promise<T> => {
    const record = await usableRecord(scope, context)

    try {
      return await run(record)
    } catch (error) {
      if (!isLightningError(error, 'credentials')) throw error

      return run(await renew(scope, context))
    }
  }

  const openNode = (
    scope: LightningScope,
    { capability, chain, network }: ScopeContext,
    record: LightningNodeRecord,
  ): Promise<LightningNode> =>
    // Credentials change only through renew, enable and re-create, which drop the session.
    sessions.node(scope, `${record.endpointId}:${record.providerNodeId}`, () =>
      capability.provider.connect({
        account: capability.accountSecret(scope, chain),
        credentials: record.credentials,
        endpoint: network.endpoint,
      }),
    )

  const withNode = async <T>(
    scope: LightningScope,
    run: (node: LightningNode, context: ScopeContext, record: LightningNodeRecord) => Promise<T>,
  ): Promise<T> => {
    const context = await requireContext(scope)

    return withRecord(scope, context, async record =>
      run(await openNode(scope, context, record), context, record),
    )
  }

  const startingStatus = (record: LightningNodeRecord, since: number): LightningStatus =>
    record.lnNodeId === null ? { since, state: 'starting' } : { since, state: 'waking' }

  /** The status a phase other than `running` stands for. */
  const notRunningStatus = (
    phase: Exclude<ProviderPhase, 'running'>,
    record: LightningNodeRecord,
    since: number,
  ): LightningStatus => {
    switch (phase) {
      case 'stopped':
        return { state: 'asleep' }
      case 'failed':
        return { code: 'node-failed', state: 'failed' }
      // Not lost: being deleted, so "create a new node" is not offered.
      case 'deleting':
        return { code: 'node-deleting', state: 'failed' }
      case 'starting':
      case 'unknown':
        return startingStatus(record, since)
    }
  }

  /** Failures a status reports instead of rejecting. */
  const failureStatus = (
    error: unknown,
    scope: LightningScope,
    record: LightningNodeRecord | null,
  ): LightningStatus => {
    if (isLightningError(error, 'credentials')) return { code: 'credentials', state: 'failed' }
    if (isLightningError(error, 'transport')) return { code: 'unreachable', state: 'failed' }
    if (isLightningError(error, 'unavailable') && record) {
      return startingStatus(record, sessions.notRunningSince(scope, clock.now()))
    }

    throw error
  }

  const activeStatus = async (
    scope: LightningScope,
    context: ScopeContext,
  ): Promise<LightningStatus> => {
    let seen: LightningNodeRecord | null = null

    try {
      return await withRecord(scope, context, async record => {
        seen = record

        const node = await openNode(scope, context, record)
        const phase = await node.phase()

        if (phase !== 'running') {
          return notRunningStatus(phase, record, sessions.notRunningSince(scope, clock.now()))
        }

        sessions.markRunning(scope)

        const info = await node.info()

        if (info.network !== context.network.expectedNetwork) {
          return { code: 'wrong-network', state: 'failed' }
        }

        if (record.lnNodeId !== info.id) {
          await records.update(scope, current => ({ ...current, lnNodeId: info.id }))
        }

        const [funds, channels] = await Promise.all([node.funds(), node.channels()])
        const ids = context.capability.assetIds(context.chain)
        const assets = perAsset(funds, channels).map(row => ({
          canReceive: row.canReceive.toString(),
          canSend: row.canSend.toString(),
          rawAssetId: ids.toRaw(row.providerAssetId),
          readiness: assetReadiness({
            channelStates: row.channelStates,
            hasArrivingFunds: row.arriving > 0n,
          }),
        }))

        return {
          assets,
          custody: record.custody,
          readiness: combinedReadiness(assets.map(asset => asset.readiness)),
          state: 'on',
        }
      })
    } catch (error) {
      const status = failureStatus(error, scope, seen)

      log.warn('Lightning status reports a failure', { error, state: status.state })

      return status
    }
  }

  const passiveStatus = async (
    scope: LightningScope,
    context: ScopeContext,
  ): Promise<LightningStatus> => {
    let seen: LightningNodeRecord | null = null

    try {
      return await withRecord(scope, context, async record => {
        seen = record

        const { phase } = await context.capability.provider.summary({
          credentials: record.credentials,
          endpoint: context.network.endpoint,
        })

        if (phase === 'running') {
          return { assets: [], custody: record.custody, readiness: null, state: 'on' }
        }

        return notRunningStatus(phase, record, sessions.notRunningSince(scope, clock.now()))
      })
    } catch (error) {
      const status = failureStatus(error, scope, seen)

      log.warn('Lightning status reports a failure', { error, state: status.state })

      return status
    }
  }

  const invoiceOf = (ids: LightningAssetIds, invoice: ProviderInvoice): LightningInvoice => ({
    amount: invoice.amount,
    createdAt: invoice.createdAt,
    description: invoice.description,
    expiresAt: invoice.expiresAt,
    label: invoice.label,
    paidAt: invoice.paidAt,
    paymentHash: invoice.paymentHash,
    preimage: invoice.preimage,
    qrText: invoice.wrapped ?? invoice.bolt11.toUpperCase(),
    rawAssetId: ids.toRaw(invoice.providerAssetId),
    received: invoice.received,
    shareText: invoice.wrapped ?? invoice.bolt11,
    status: invoice.status,
  })

  const paymentOf = (
    ids: LightningAssetIds,
    { providerAssetId, swap, ...payment }: ProviderPayment,
  ): LightningPaymentDetail => ({
    ...payment,
    rawAssetId: ids.toRaw(providerAssetId),
    swap: swap && { fromRawAssetId: ids.toRaw(swap.fromProviderAssetId), spent: swap.spent },
  })

  const startedPaymentOf = (payment: StartedPayment): LightningPaymentDetail => ({
    ...payment,
    completedAt: null,
    destination: null,
    fee: null,
    parts: null,
    preimage: null,
    sent: null,
    status: 'pending',
    swap: null,
  })

  /** Payments the node reports final are no longer this phone's to track. */
  const settleFinal = (scope: LightningScope, payments: readonly ProviderPayment[]): void => {
    for (const payment of payments) {
      const result = finalResultOf(payment)

      if (result) pending.settle(scope, result)
    }
  }

  const service: LightningService = {
    async availability(scope) {
      const { network } = await contextOf(scope)

      return network
        ? { available: true, isTestNetwork: network.isTestNetwork }
        : { available: false, reason: 'no-service-for-chain' }
    },

    async status(scope, mode) {
      const { capability, chain, network } = await contextOf(scope)

      if (!capability || !network || !(await records.current(scope))) return { state: 'off' }

      const context = { capability, chain, network }

      return mode === 'active' ? activeStatus(scope, context) : passiveStatus(scope, context)
    },

    async enable(scope) {
      const context = await requireContext(scope)
      const { capability, chain, network } = context
      const { registrar } = capability
      const previous = await records.current(scope)
      const attached = await registrar.attach({
        account: capability.accountSecret(scope, chain),
        endpoint: network.endpoint,
      })
      const known = previous?.providerNodeId === attached.providerNodeId ? previous : null

      // Written before anything else talks to the node: a later failure leaves a usable record.
      await records.put({
        accountGroupId: scope.accountGroupId,
        backup: known?.backup ?? null,
        chainId: scope.chainId,
        credentials: attached.credentials,
        custody: registrar.custody,
        derivation: registrar.derivation,
        enabledAt: known?.enabledAt ?? clock.now(),
        endpointId: network.endpoint.id,
        lnNodeId: known?.lnNodeId ?? null,
        provider: registrar.provider,
        providerNodeId: attached.providerNodeId,
        role: 'current',
      })
      sessions.drop(scope)
      changed(scope)

      return { restored: !attached.created, status: await activeStatus(scope, context) }
    },

    async recreateNode(scope) {
      const context = await requireContext(scope)
      const status = await activeStatus(scope, context)

      if (status.state !== 'failed' || status.code !== 'node-failed') {
        throw new LightningError('invalid-state', 'Only a failed node can be created anew.')
      }

      const { capability, chain, network } = context
      const record = await usableRecord(scope, context)
      const created = await capability.registrar.recreate({
        account: capability.accountSecret(scope, chain),
        credentials: record.credentials,
        endpoint: network.endpoint,
      })

      await records.update(scope, current => ({
        ...current,
        backup: null,
        credentials: created.credentials,
        endpointId: network.endpoint.id,
        lnNodeId: null,
        providerNodeId: created.providerNodeId,
      }))
      sessions.drop(scope)
      changed(scope)

      return activeStatus(scope, context)
    },

    suspend: () => sessions.release(),

    assets: scope =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)

        return (await node.assets()).map(({ price, providerAssetId, ...asset }) => ({
          ...asset,
          price: price && {
            feeBase: price.feeBase,
            fromRawAssetId: ids.toRaw(price.fromProviderAssetId),
            ratePpm: price.ratePpm,
          },
          providerAssetId,
          rawAssetId: ids.toRaw(providerAssetId),
        }))
      }),

    balances: scope =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)
        const [funds, channels] = await Promise.all([node.funds(), node.channels()])

        return {
          assets: perAsset(funds, channels).map(row => ({
            canReceive: row.canReceive.toString(),
            canSend: row.canSend.toString(),
            inChannels: row.inChannels.toString(),
            moving: row.moving.toString(),
            rawAssetId: ids.toRaw(row.providerAssetId),
            waiting: row.waiting.toString(),
          })),
          feeBalance: funds.feeBalance,
        }
      }),

    // Addresses are read without the node; only a Lightning request reaches it, to decode.
    async parsePaymentInput(scope, text) {
      const { capability, chain } = await contextOf(scope)

      if (!capability) {
        throw new LightningError('not-available', 'This chain has no Lightning side.')
      }

      return capability.readPaymentInput(scope, chain, text, request =>
        withNode(scope, node => node.decode(request)),
      )
    },

    createInvoice: (scope, { amount, description, options, rawAssetId }) =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)
        const isNative = rawAssetId === ids.nativeRawAssetId

        if (!isNative && amount === null) {
          throw new LightningError('invalid-request', 'An asset invoice needs an amount.')
        }

        if (!isNative && options !== undefined) {
          throw new LightningError('invalid-request', 'Invoice options apply to the native asset.')
        }

        const { label, ...providerOptions } = options ?? {}

        return invoiceOf(
          ids,
          await node.createInvoice({
            amount,
            description,
            label: label ?? `lightspear-${crypto.randomUUID()}`,
            options: options && providerOptions,
            providerAssetId: ids.toProvider(rawAssetId),
          }),
        )
      }),

    invoice: (scope, paymentHash) =>
      withNode(scope, async (node, { capability, chain }) => {
        const [invoice] = await node.invoices({ paymentHash })

        if (!invoice) throw new LightningError('not-found', 'No invoice with this payment hash.')

        return invoiceOf(capability.assetIds(chain), invoice)
      }),

    invoices: scope =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)

        return (await node.invoices())
          .map(invoice => invoiceOf(ids, invoice))
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      }),

    async pay(scope, { amount, idempotencyKey, options, request }) {
      if (!idempotencyKey) throw new LightningError('invalid-request', 'Missing idempotency key')

      const { paymentHash } = request
      let amountPaid: string
      let providerInput: (ids: LightningAssetIds) => ProviderPayInput

      if (request.kind === 'bolt11') {
        if ((request.amount === null) === (amount === undefined)) {
          throw new LightningError(
            'invalid-request',
            request.amount === null
              ? 'This invoice needs an amount.'
              : 'This invoice sets its own amount.',
          )
        }

        amountPaid = request.amount ?? amount!
        providerInput = () => ({ amount, kind: 'bolt11', options, request: request.request })
      } else {
        if (amount !== undefined || options !== undefined) {
          throw new LightningError(
            'invalid-request',
            'An asset invoice takes no amount or options.',
          )
        }

        amountPaid = request.amount
        // A wrapped native invoice in its own asset is just its BOLT11.
        providerInput = ids =>
          request.rawAssetId === ids.nativeRawAssetId
            ? { kind: 'bolt11', request: request.bolt11 }
            : {
                fromProviderAssetId: ids.toProvider(request.rawAssetId),
                kind: 'asset-invoice',
                wrapped: request.wrapped,
              }
      }

      return withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)
        const known = pending.known(scope, idempotencyKey, paymentHash)

        if (known) {
          const result = await known

          if (result.status !== 'pending') return result

          // Its outcome was unknown: the node may know it by now.
          const [reported] = await node.payments({ paymentHash })
          const final = reported && finalResultOf(reported)

          if (!final) return result

          pending.settle(scope, final)

          return final
        }

        return pending.start(
          scope,
          idempotencyKey,
          {
            amount: amountPaid,
            bolt11: request.kind === 'bolt11' ? request.request : request.bolt11,
            createdAt: clock.now(),
            description: request.kind === 'bolt11' ? request.description : null,
            paymentHash,
            rawAssetId: request.kind === 'bolt11' ? ids.nativeRawAssetId : request.rawAssetId,
          },
          () => sessions.holding(scope, () => node.pay(providerInput(ids))),
        )
      })
    },

    payment: (scope, paymentHash) =>
      withNode(scope, async (node, { capability, chain }) => {
        const payments = await node.payments({ paymentHash })
        const [payment] = payments

        settleFinal(scope, payments)

        if (payment) return paymentOf(capability.assetIds(chain), payment)

        const started = pending.pending(scope).find(entry => entry.paymentHash === paymentHash)

        if (!started) throw new LightningError('not-found', 'No payment with this payment hash.')

        return startedPaymentOf(started)
      }),

    activity: scope =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)
        const [payments, invoices] = await Promise.all([node.payments(), node.invoices()])

        settleFinal(scope, payments)

        const reported = new Set(payments.map(payment => payment.paymentHash))
        const items: LightningActivityItem[] = [
          ...payments.map(payment => {
            const detail = paymentOf(ids, payment)

            return { at: detail.completedAt ?? detail.createdAt, detail, kind: 'payment' as const }
          }),
          ...pending
            .pending(scope)
            .filter(started => !reported.has(started.paymentHash))
            .map(started => ({
              at: started.createdAt,
              detail: startedPaymentOf(started),
              kind: 'payment' as const,
            })),
          ...invoices
            .filter(invoice => invoice.status === 'paid')
            .map(invoice => ({
              at: invoice.paidAt ?? invoice.createdAt ?? 0,
              invoice: invoiceOf(ids, invoice),
              kind: 'invoice' as const,
            })),
        ]

        return sortLightningActivity(items)
      }),
  }

  return {
    async purgeAccount(accountGroupId) {
      sessions.dropAccount(accountGroupId)
      pending.removeAccount(accountGroupId)
      await records.removeAccount(accountGroupId)
    },
    service,
  }
}

/** The node's final outcome of a payment; null while pending or without the preimage yet. */
function finalResultOf(
  payment: ProviderPayment,
): Exclude<PaymentResult, { status: 'pending' }> | null {
  const { fee, paymentHash, preimage, status } = payment

  if (status === 'failed') return { code: 'payment-failed', paymentHash, status }
  if (status === 'complete' && preimage !== null) return { fee, paymentHash, preimage, status }

  return null
}

type AssetTotals = {
  providerAssetId: string
  channelStates: ProviderChannel['state'][]
  inChannels: bigint
  moving: bigint
  waiting: bigint
  /** The unconfirmed part of `waiting`. */
  arriving: bigint
  canSend: bigint
  canReceive: bigint
}

/** Per asset the node holds anything of: our side of channels by state, on-chain funds. */
function perAsset(funds: NodeFunds, channels: readonly ProviderChannel[]): AssetTotals[] {
  const totals = new Map<string, AssetTotals>()
  const totalsOf = (providerAssetId: string): AssetTotals => {
    let row = totals.get(providerAssetId)

    if (!row) {
      row = {
        arriving: 0n,
        canReceive: 0n,
        canSend: 0n,
        channelStates: [],
        inChannels: 0n,
        moving: 0n,
        providerAssetId,
        waiting: 0n,
      }
      totals.set(providerAssetId, row)
    }

    return row
  }

  for (const output of funds.outputs) {
    const row = totalsOf(output.providerAssetId)

    row.waiting += BigInt(output.amount)
    if (!output.confirmed) row.arriving += BigInt(output.amount)
  }

  for (const channel of channels) {
    const row = totalsOf(channel.providerAssetId)

    row.channelStates.push(channel.state)

    // Live channels only: a closed channel's funds are back on chain.
    if (channel.state === 'normal') {
      row.inChannels += BigInt(channel.ours)
      row.canSend += BigInt(channel.spendable)
      row.canReceive += BigInt(channel.receivable)
    } else if (channel.state === 'opening' || channel.state === 'closing') {
      row.moving += BigInt(channel.ours)
    }
  }

  return [...totals.values()]
}
