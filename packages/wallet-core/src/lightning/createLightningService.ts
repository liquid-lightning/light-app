import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { TransferReview } from '../accounts/types'
import type { ChainGroupId, ChainRecord } from '../chains/ChainRecord'
import type { Clock, CryptoPort, Logger, WalletEvents } from '../ports'
import { createKeyedSerialQueue } from '../shared/keyedSerialQueue'
import { mergeActivityPage, type MergedActivityPage, sortLightningActivity } from './activityMerge'
import {
  type ChainGroupLightning,
  type CloseChannelResult,
  type CreateInvoiceInput,
  type FaucetClaimResult,
  type FeeBalanceTopUpInput,
  type InspectWithdrawInput,
  LIGHTNING_LABEL_ORIGIN,
  type LightningActivityItem,
  type LightningActivityOptions,
  type LightningAsset,
  type LightningAssetIds,
  type LightningAvailability,
  type LightningBalances,
  type LightningChannels,
  type LightningFaucet,
  type LightningFeeBalance,
  type LightningInvoice,
  type LightningNetwork,
  type LightningNode,
  type LightningNodeInfo,
  type LightningNodeTransaction,
  type LightningPaymentDetail,
  type LightningScope,
  type LightningStatus,
  type LightningUtxo,
  type LightningWalletAction,
  type Msat,
  type NodeFunds,
  type NodeSendInput,
  type OnChainMoveResult,
  type OpenChannelInput,
  type PayableRequest,
  type PaymentInput,
  type PaymentQuote,
  type PaymentResult,
  type PayInput,
  type ProviderAssetPayable,
  type ProviderChannel,
  type ProviderInvoice,
  type ProviderPayment,
  type ProviderPayInput,
  type ProviderPhase,
  type QuotePaymentInput,
  type RouteCheck,
  type RouteCheckInput,
  type SwapService,
  type TopUpInput,
  type WithdrawInput,
  type WithdrawReview,
} from './contract'
import { isLightningError, LightningError } from './errors'
import { createKeyedMoves } from './keyedMoves'
import { readMsat } from './msat'
import type { LightningNodeRecord, LightningNodeRecords } from './nodeRecords'
import { createNodeSessions } from './nodeSessions'
import { createPendingPayments, type PendingPayment } from './pendingPayments'
import { assetReadiness, combinedReadiness } from './readiness'
import { createUnresolvedRequests } from './unresolvedRequests'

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
  /** What paying `request` with another asset costs; a BOLT11 needs a fixed amount, a BOLT12 cannot. */
  quotePayment: (scope: LightningScope, input: QuotePaymentInput) => Promise<PaymentQuote>
  /**
   * Pays `request` with `fromRawAssetId` (null = Automatic). A key repeats its first payment. An
   * unknown outcome is `pending` (never `failed`); `payment` and `activity` resolve it from the
   * node. A BOLT12 request has no payment hash before it is paid: an unknown outcome rejects
   * instead (`isLightningOutcomeUnknown`), the key keeps rejecting so it never pays twice, and a
   * new key for the same request rejects with `invalid-state` until the node lists a final
   * payment of the request or `clearUnresolvedPayment` clears it. Emits `lightningChanged` once
   * the payment resolves (complete, failed or pending).
   */
  pay: (scope: LightningScope, input: PayInput) => Promise<PaymentResult>
  /**
   * Lets a new key pay the BOLT12 `request` again after a payment of it whose outcome is unknown
   * (the user checked the node's activity). The old key keeps rejecting.
   */
  clearUnresolvedPayment: (scope: LightningScope, request: string) => void
  payment: (scope: LightningScope, paymentHash: string) => Promise<LightningPaymentDetail>

  /**
   * A wallet send to a fresh node address, as it would be sent, quoted at each fee speed; the
   * review's `amount` is what a send-all moves.
   */
  inspectTopUp: (
    scope: LightningScope,
    input: Pick<TopUpInput, 'amount' | 'rawAssetId'>,
  ) => Promise<TransferReview>
  /**
   * Sends from the account's wallet to a fresh node address, labelled `top-up`; the funds count on
   * the node once it sees them. A key returns its first send. Emits `lightningChanged`.
   */
  topUp: (scope: LightningScope, input: TopUpInput) => Promise<OnChainMoveResult>
  inspectWithdraw: (scope: LightningScope, input: InspectWithdrawInput) => Promise<WithdrawReview>
  /**
   * Sends the node's on-chain funds to a fresh address of the account's wallet, labelled
   * `withdraw`. Channel funds come back only by closing the channel. A key returns its first
   * withdrawal; one of unknown outcome rejects again rather than sending twice. An issued asset
   * needs a fee balance above zero (`invalid-state`). Emits `lightningChanged`.
   */
  withdraw: (scope: LightningScope, input: WithdrawInput) => Promise<OnChainMoveResult>
  /**
   * Opens a dual-funded channel with the provider's swap service (`not-found` without one). An
   * issued-asset channel needs `LightningFeeBalance.assetChannelMinimum` of fee balance
   * (`invalid-state`). Opens and other moves run one at a time per scope. Emits `lightningChanged`.
   */
  openChannel: (
    scope: LightningScope,
    input: OpenChannelInput,
  ) => Promise<{ txid: string; channelId: string }>
  /**
   * Lightning activity (payments, pending first, and paid invoices) merged with the wallet's
   * top-ups and withdrawals (or every wallet transaction, per `options`), a page at a time;
   * `cursor` is the previous page's `nextCursor`, read with the same `options`.
   */
  activity: (
    scope: LightningScope,
    cursor: string | null,
    options?: LightningActivityOptions,
  ) => Promise<MergedActivityPage>

  advanced: {
    channels: (scope: LightningScope) => Promise<LightningChannels>
    /** Emits `lightningChanged`. */
    closeChannel: (scope: LightningScope, channelId: string) => Promise<CloseChannelResult>
    node: (scope: LightningScope) => Promise<LightningNodeInfo>
    /** The provider's node every channel opens with; null when the service has none. */
    swapService: (scope: LightningScope) => Promise<SwapService | null>
    /** A fresh node address for the asset: the Lightning wallet's or the asset wallet's. */
    nodeReceiveAddress: (scope: LightningScope, rawAssetId: string) => Promise<string>
    /** Sends node funds to any address, with the rules of `withdraw`. Emits `lightningChanged`. */
    nodeSend: (scope: LightningScope, input: NodeSendInput) => Promise<OnChainMoveResult>
    utxos: (scope: LightningScope) => Promise<LightningUtxo[]>
    /** The node's on-chain transactions, both wallets merged by txid, unconfirmed then newest first. */
    nodeHistory: (scope: LightningScope) => Promise<LightningNodeTransaction[]>
    routeCheck: (scope: LightningScope, input: RouteCheckInput) => Promise<RouteCheck>
    feeBalance: (scope: LightningScope) => Promise<LightningFeeBalance>
    /**
     * Moves native funds from the node's Lightning wallet to its asset wallet's fee balance,
     * usable after one confirmation. A key returns its first move. Emits `lightningChanged`.
     */
    topUpFeeBalance: (
      scope: LightningScope,
      input: FeeBalanceTopUpInput,
    ) => Promise<OnChainMoveResult>
    /** Test networks only (`not-available` elsewhere). */
    faucet: (scope: LightningScope, rawAssetId: string) => Promise<LightningFaucet>
    /**
     * Test networks only. A refused claim reads the faucet again and returns it with the code.
     * Emits `lightningChanged` after a claim.
     */
    claimFaucet: (scope: LightningScope, rawAssetId: string) => Promise<FaucetClaimResult>
  }
}

/** The least fee balance an issued-asset channel opens with (light-app `SheetHost.kt:1381`). */
export const ASSET_CHANNEL_MIN_FEE_BALANCE: Msat = '3000000'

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
  const unresolved = createUnresolvedRequests()
  const moves = createKeyedMoves()
  const serial = createKeyedSerialQueue()

  // Keyed moves stay through a lock: a key whose money moved, or may have, must not move again
  // after the unlock.
  onLocked(() => sessions.release())

  /** Runs node and wallet moves of the scope one at a time. */
  const serially = <T>(scope: LightningScope, task: () => Promise<T>): Promise<T> =>
    serial.run(`${scope.accountGroupId}::${scope.chainId}`, task)

  /**
   * A money move under its idempotency key, one at a time per scope. `move` makes the call that
   * moves money through `handOver`; a failure after it for which the hand-over's `outcomeUnknown`
   * holds keeps the key bound, since the money may have moved. Any other failure frees the key.
   */
  const keyedMove = async <T>(
    scope: LightningScope,
    idempotencyKey: string,
    move: (handOver: HandOver) => Promise<T>,
  ): Promise<T> => {
    if (!idempotencyKey) throw new LightningError('invalid-request', 'Missing idempotency key')

    let outcomeUnknown: ((error: unknown) => boolean) | null = null
    const handOver: HandOver = (call, unknown = isProviderOutcomeUnknown) => {
      outcomeUnknown = unknown

      return call()
    }

    return moves.run(
      scope,
      idempotencyKey,
      () => serially(scope, () => move(handOver)),
      error => outcomeUnknown?.(error) ?? false,
    )
  }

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

  /** Tells the app; after a move its result stands, so a failing listener is only logged. */
  const changed = (scope: LightningScope): void => {
    try {
      events.emit('lightningChanged', {
        accountGroupId: scope.accountGroupId,
        chainId: scope.chainId,
      })
    } catch (error) {
      log.warn('A lightningChanged listener failed', { error })
    }
  }

  /** Labels a wallet transaction of a move that happened; its result stands without the label. */
  const labelMove = async (
    capability: ChainGroupLightning,
    txid: string,
    action: LightningWalletAction,
  ): Promise<void> => {
    try {
      await capability.wallet.label(txid, action)
    } catch (error) {
      log.warn('Labelling a Lightning wallet transaction failed', { action, error, txid })
    }
  }

  const requireRecord = async (scope: LightningScope): Promise<LightningNodeRecord> => {
    const record = await records.current(scope)

    if (!record) throw new LightningError('not-enabled', 'Lightning is not on for this account.')

    return record
  }

  const openNode = (
    scope: LightningScope,
    { capability, chain }: ScopeContext,
    record: LightningNodeRecord,
  ): Promise<LightningNode> =>
    // The node changes only through enable and re-create, which drop the session.
    sessions.node(scope, record.providerNodeId, () => capability.client.connect(scope, chain))

  const withNode = async <T>(
    scope: LightningScope,
    run: (node: LightningNode, context: ScopeContext, record: LightningNodeRecord) => Promise<T>,
  ): Promise<T> => {
    const context = await requireContext(scope)
    const record = await requireRecord(scope)

    return run(await openNode(scope, context, record), context, record)
  }

  /**
   * Wakes the node and rejects with `unavailable` until it runs (plan §7.3), so a move is never
   * handed to a node ember would not forward it to.
   */
  const requireRunning = async (scope: LightningScope, node: LightningNode): Promise<void> => {
    if ((await node.phase()) !== 'running') {
      sessions.notRunningSince(scope, clock.now())

      throw new LightningError('unavailable', 'The node is not running yet.')
    }

    sessions.markRunning(scope)
  }

  /**
   * A move of money on the running node, its connection kept open through `suspend()` and a lock
   * until the move settles.
   */
  const withMovingNode = <T>(
    scope: LightningScope,
    run: (node: LightningNode, context: ScopeContext) => Promise<T>,
  ): Promise<T> =>
    withNode(scope, async (node, context) => {
      await requireRunning(scope, node)

      return sessions.holding(scope, () => run(node, context))
    })

  /** `amount` in the chain's base units, above zero: what on-chain sends and channels take. */
  const baseUnitsOf = (capability: ChainGroupLightning, amount: Msat): string => {
    readMsat(amount, 'Amount')

    const units = capability.toBaseUnits(amount)

    if (units === '0') throw new LightningError('invalid-request', 'The amount must be above zero.')

    return units
  }

  /** A top-up's wallet transfer amount: base units, or the wallet's send-all (native asset). */
  const topUpTransfer = (
    capability: ChainGroupLightning,
    ids: LightningAssetIds,
    { amount, rawAssetId }: Pick<TopUpInput, 'amount' | 'rawAssetId'>,
  ): { amount: string; sendAll?: true } => {
    if (typeof amount === 'string') return { amount: baseUnitsOf(capability, amount) }

    if (rawAssetId !== ids.nativeRawAssetId) {
      throw new LightningError('invalid-request', 'Sending all applies to the native asset only.')
    }

    // The wallet's send-all takes no amount.
    return { amount: '0', sendAll: true }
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

    // The provider has no node for the record (a re-create that deleted it, then failed): it is
    // lost, so creating it anew is offered.
    if (isLightningError(error, 'not-found') && record) {
      return { code: 'node-failed', state: 'failed' }
    }

    throw error
  }

  const activeStatus = async (
    scope: LightningScope,
    context: ScopeContext,
  ): Promise<LightningStatus> => {
    let seen: LightningNodeRecord | null = null

    try {
      const record = await requireRecord(scope)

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
      const record = await requireRecord(scope)

      seen = record

      const { phase } = await context.capability.client.summary(scope, context.chain)

      if (phase === 'running') {
        return { assets: [], custody: record.custody, readiness: null, state: 'on' }
      }

      return notRunningStatus(phase, record, sessions.notRunningSince(scope, clock.now()))
    } catch (error) {
      const status = failureStatus(error, scope, seen)

      log.warn('Lightning status reports a failure', { error, state: status.state })

      return status
    }
  }

  const invoiceOf = (ids: LightningAssetIds, invoice: ProviderInvoice): LightningInvoice => {
    const request = invoice.bolt11 === null ? invoice.bolt12 : invoice.bolt11

    return {
      amount: invoice.amount,
      createdAt: invoice.createdAt,
      description: invoice.description,
      expiresAt: invoice.expiresAt,
      label: invoice.label,
      paidAt: invoice.paidAt,
      paymentHash: invoice.paymentHash,
      preimage: invoice.preimage,
      qrText: invoice.wrapped ?? request.toUpperCase(),
      rawAssetId: ids.toRaw(invoice.providerAssetId),
      received: invoice.received,
      shareText: invoice.wrapped ?? request,
      status: invoice.status,
    }
  }

  const paymentOf = (
    scope: LightningScope,
    ids: LightningAssetIds,
    { providerAssetId, swap, ...payment }: ProviderPayment,
  ): LightningPaymentDetail => ({
    ...payment,
    rawAssetId: ids.toRaw(providerAssetId),
    routing: payment.status === 'pending' && pending.routing(scope, payment.paymentHash),
    swap: swap && { fromRawAssetId: ids.toRaw(swap.fromProviderAssetId), spent: swap.spent },
  })

  /** A fresh node address receiving `rawAssetId`. */
  const nodeAddressFor = (
    node: LightningNode,
    ids: LightningAssetIds,
    rawAssetId: string,
  ): Promise<string> =>
    rawAssetId === ids.nativeRawAssetId ? node.newAddress() : node.newAssetAddress()

  /** The node's confirmed on-chain funds of the asset not being spent. */
  const availableOnNode = (funds: NodeFunds, providerAssetId: string): bigint =>
    funds.outputs
      .filter(
        output =>
          output.providerAssetId === providerAssetId && output.confirmed && !output.reserved,
      )
      .reduce((sum, output) => sum + BigInt(output.amount), 0n)

  /** Sends the node's on-chain funds of `rawAssetId` to `address` (withdraw, node send). */
  const sendFromNode = async (
    node: LightningNode,
    capability: ChainGroupLightning,
    ids: LightningAssetIds,
    { address, amount, feeRate, rawAssetId }: Omit<NodeSendInput, 'idempotencyKey'>,
    handOver: HandOver,
  ): Promise<OnChainMoveResult> => {
    if (rawAssetId === ids.nativeRawAssetId) {
      if (typeof amount === 'string') baseUnitsOf(capability, amount)

      return handOver(() => node.withdraw({ address, amount, feeRate }))
    }

    if (feeRate !== undefined) {
      throw new LightningError('invalid-request', 'A fee rate applies to the native asset only.')
    }

    const providerAssetId = ids.toProvider(rawAssetId)
    const funds = await node.funds()

    if (BigInt(funds.feeBalance) <= 0n) {
      throw new LightningError('invalid-state', 'Sending an asset needs a fee balance.')
    }

    const sent =
      typeof amount === 'string' ? amount : availableOnNode(funds, providerAssetId).toString()

    baseUnitsOf(capability, sent)

    return handOver(() => node.sendAsset({ address, amount: sent, providerAssetId }))
  }

  /** A test network's scope context; faucets exist on test networks only. */
  const requireTestNetwork = async (scope: LightningScope): Promise<void> => {
    const { network } = await requireContext(scope)

    if (!network.isTestNetwork) {
      throw new LightningError('not-available', 'Faucets exist on test networks only.')
    }
  }

  /** Payments (pending first) and paid invoices, newest first. */
  const lightningActivity = (scope: LightningScope): Promise<LightningActivityItem[]> =>
    withNode(scope, async (node, { capability, chain }) => {
      const ids = capability.assetIds(chain)
      const [payments, invoices] = await Promise.all([node.payments(), node.invoices()])

      reconcile(
        scope,
        payments,
        pending.pending(scope).map(started => started.paymentHash),
      )

      const reported = new Set(payments.map(payment => payment.paymentHash))
      const items: LightningActivityItem[] = [
        ...payments.map(payment => {
          const detail = paymentOf(scope, ids, payment)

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
    })

  const startedPaymentOf = (payment: PendingPayment): LightningPaymentDetail => ({
    ...payment,
    bolt12: null,
    completedAt: null,
    destination: null,
    fee: null,
    parts: null,
    preimage: null,
    sent: null,
    status: 'pending',
    swap: null,
  })

  /**
   * The payments the node reports: final ones are no longer this phone's to track (by hash, and
   * by BOLT12 request for those of unknown outcome), and a hash of `asked` it does not report
   * frees a payment of it that never reached the node.
   */
  const reconcile = (
    scope: LightningScope,
    payments: readonly ProviderPayment[],
    asked: readonly string[],
  ): void => {
    const attemptsByHash = new Map<string, ProviderPayment[]>()

    for (const payment of payments) {
      const attempts = attemptsByHash.get(payment.paymentHash)

      if (attempts) attempts.push(payment)
      else attemptsByHash.set(payment.paymentHash, [payment])
    }

    for (const attempts of attemptsByHash.values()) {
      const result = reportedOutcome(attempts)

      if (result) pending.settle(scope, result)
    }

    for (const paymentHash of asked) {
      if (!attemptsByHash.has(paymentHash)) pending.forgetUnforwarded(scope, paymentHash)
    }

    // The node lists a BOLT12 invoice as paid as is; an offer's payment lists the invoice it
    // fetched, so only clearing resolves an offer.
    for (const request of unresolved.list(scope)) {
      if (reportedOutcome(payments.filter(payment => payment.bolt12 === request))) {
        unresolved.delete(scope, request)
      }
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
      const { client } = context.capability
      const previous = await records.current(scope)
      const attached = await client.attach(scope, context.chain)
      const known = previous?.providerNodeId === attached.providerNodeId ? previous : null

      // Written before anything else talks to the node: a later failure leaves a usable record.
      await records.put({
        accountGroupId: scope.accountGroupId,
        backup: known?.backup ?? null,
        chainId: scope.chainId,
        custody: client.custody,
        derivation: client.derivation,
        enabledAt: known?.enabledAt ?? clock.now(),
        lnNodeId: known?.lnNodeId ?? null,
        provider: client.provider,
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

      await requireRecord(scope)

      const created = await context.capability.client.recreate(scope, context.chain)

      await records.update(scope, current => ({
        ...current,
        backup: null,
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
        const [funds, channels, assets] = await Promise.all([
          node.funds(),
          node.channels(),
          node.assets(),
        ])
        const supported = assets.map(asset => asset.providerAssetId)

        return {
          assets: perAsset(funds, channels, supported).map(row => ({
            canReceive: row.canReceive.toString(),
            canSend: row.canSend.toString(),
            inChannels: row.inChannels.toString(),
            moving: row.moving.toString(),
            onNode: row.onNode.toString(),
            onNodeConfirmed: row.onNodeConfirmed.toString(),
            rawAssetId: ids.toRaw(row.providerAssetId),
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

        if (amount !== null) readMsat(amount, 'Amount')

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

    quotePayment: (scope, { fromRawAssetId, request }) =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)
        const requestAsset =
          request.kind === 'asset-invoice' ? request.rawAssetId : ids.nativeRawAssetId
        // The request's own asset prices with the provider's first pair, as no choice does.
        const from =
          fromRawAssetId === undefined || fromRawAssetId === null || fromRawAssetId === requestAsset
            ? null
            : ids.toProvider(fromRawAssetId)
        const quote = await node.quote({
          fromProviderAssetId: from,
          payable: assetPayableOf(request),
        })

        return {
          feeBase: quote.feeBase,
          fromRawAssetId: ids.toRaw(quote.fromProviderAssetId),
          ratePpm: quote.ratePpm,
          tiers: quote.tiers,
        }
      }),

    async pay(scope, { amount, fromRawAssetId, idempotencyKey, options, request, tier }) {
      if (!idempotencyKey) throw new LightningError('invalid-request', 'Missing idempotency key')

      const { capability, chain } = await requireContext(scope)
      const ids = capability.assetIds(chain)
      const nativePayment =
        request.kind !== 'asset-invoice' &&
        (fromRawAssetId === null || fromRawAssetId === ids.nativeRawAssetId)
      /** xpay's input, checked as light-app's Pay sheet does: an amount only when the request has none. */
      const xpayInput = (
        payable: Extract<PayableRequest, { kind: 'bolt11' | 'bolt12' }>,
      ): ProviderPayInput => {
        if ((payable.amount === null) === (amount === undefined)) {
          throw new LightningError(
            'invalid-request',
            payable.amount === null
              ? 'This request needs an amount.'
              : 'This request sets its own amount.',
          )
        }

        if (tier !== undefined) {
          throw new LightningError('invalid-request', 'A tier applies to asset payments only.')
        }

        if (amount !== undefined) readMsat(amount, 'Amount')
        if (options?.maxFee !== undefined) readMsat(options.maxFee, 'Maximum fee')
        if (options?.partial !== undefined) readMsat(options.partial, 'Partial amount')

        return { amount, kind: payable.kind, options, request: payable.request }
      }

      if (request.kind === 'bolt12') {
        if (!nativePayment) {
          throw new LightningError('invalid-request', 'A BOLT12 request pays in the native asset.')
        }

        const providerInput = xpayInput(request)
        // No payment hash to track it by until the node answers: the key guards a repeat, the
        // request string a new key while a payment of it may have gone out.
        const result = await keyedMove(scope, idempotencyKey, handOver =>
          withMovingNode(scope, async node => {
            if (unresolved.has(scope, request.request)) {
              // The node may list it by now.
              reconcile(scope, await node.payments(), [])

              if (unresolved.has(scope, request.request)) {
                throw new LightningError(
                  'invalid-state',
                  'A payment of this request may have gone out; its outcome is unknown.',
                )
              }
            }

            try {
              return await handOver(() => node.pay(providerInput))
            } catch (error) {
              if (isProviderOutcomeUnknown(error)) unresolved.add(scope, request.request)

              throw error
            }
          }),
        )

        changed(scope)

        return result
      }

      const { paymentHash } = request
      let amountPaid: string
      let providerInput: ProviderPayInput

      if (request.kind === 'bolt11' && nativePayment) {
        amountPaid = request.amount ?? amount!
        providerInput = xpayInput(request)
      } else {
        if (amount !== undefined || options !== undefined) {
          throw new LightningError(
            'invalid-request',
            'An asset payment takes no amount or options.',
          )
        }

        const payable = assetPayableOf(request)

        amountPaid = request.kind === 'bolt11' ? request.amount! : request.amount
        providerInput = {
          fromProviderAssetId: fromRawAssetId === null ? null : ids.toProvider(fromRawAssetId),
          kind: 'asset',
          payable,
          ...(tier !== undefined && { tier }),
        }
      }

      const result = await withNode(scope, async node => {
        const known = pending.known(scope, idempotencyKey, paymentHash)

        if (known) {
          const result = await known

          if (result.status !== 'pending') return result

          // Its outcome was unknown: the node may know it by now.
          const payments = await node.payments({ paymentHash })

          reconcile(scope, payments, [paymentHash])

          const final = reportedOutcome(payments)

          if (final) return final

          // Still pending; else it never reached the node and was freed: it pays now.
          if (pending.known(scope, idempotencyKey, paymentHash)) return result
        }

        await requireRunning(scope, node)

        // Another call may have started it during the wake.
        return (
          pending.known(scope, idempotencyKey, paymentHash) ??
          pending.start(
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
            () => sessions.holding(scope, () => payOnNode(node, providerInput, paymentHash)),
          )
        )
      })

      changed(scope)

      return result
    },

    clearUnresolvedPayment: (scope, request) => unresolved.delete(scope, request),

    payment: (scope, paymentHash) =>
      withNode(scope, async (node, { capability, chain }) => {
        const payments = await node.payments({ paymentHash })
        const [payment] = payments

        reconcile(scope, payments, [paymentHash])

        if (payment) return paymentOf(scope, capability.assetIds(chain), payment)

        const started = pending.pending(scope).find(entry => entry.paymentHash === paymentHash)

        if (!started) throw new LightningError('not-found', 'No payment with this payment hash.')

        return startedPaymentOf(started)
      }),

    inspectTopUp: (scope, input) =>
      withNode(scope, async (node, { capability, chain }) => {
        const ids = capability.assetIds(chain)
        const transfer = topUpTransfer(capability, ids, input)
        const address = await nodeAddressFor(node, ids, input.rawAssetId)

        return capability.wallet.inspectSend(scope, chain, {
          ...transfer,
          rawAssetId: input.rawAssetId,
          recipientAddress: address,
        })
      }),

    // A send that may have been broadcast keeps its key, so a retry, even after a lock that made
    // the wallet forget the signed transaction, never signs a second one.
    topUp: (scope, { amount, fee, idempotencyKey, rawAssetId }) =>
      keyedMove(scope, idempotencyKey, handOver =>
        withMovingNode(scope, async (node, { capability, chain }) => {
          const ids = capability.assetIds(chain)
          const transfer = topUpTransfer(capability, ids, { amount, rawAssetId })
          const address = await nodeAddressFor(node, ids, rawAssetId)
          const { txid } = await handOver(
            () =>
              capability.wallet.send(scope, chain, {
                ...transfer,
                idempotencyKey,
                rawAssetId,
                recipientAddress: address,
                ...(fee !== undefined && { fee }),
              }),
            capability.wallet.sendMayHaveBroadcast,
          )

          await labelMove(capability, txid, 'top-up')
          changed(scope)

          return { txid }
        }),
      ),

    inspectWithdraw: (scope, { amount, rawAssetId }) =>
      withNode(scope, async (node, { capability, chain }) => {
        if (typeof amount === 'string') baseUnitsOf(capability, amount)

        const ids = capability.assetIds(chain)
        const isNative = rawAssetId === ids.nativeRawAssetId
        const [funds, channels] = await Promise.all([node.funds(), node.channels()])
        const hasChannels = channels.some(channel => channel.state !== 'closed')

        return {
          available: availableOnNode(funds, ids.toProvider(rawAssetId)).toString(),
          feeBalance: isNative ? null : funds.feeBalance,
          rawAssetId,
          // The node keeps it on chain while it has channels.
          reserve: isNative && hasChannels ? await node.emergencyReserve() : null,
        }
      }),

    withdraw: (scope, { idempotencyKey, ...input }) =>
      keyedMove(scope, idempotencyKey, handOver =>
        withMovingNode(scope, async (node, { capability, chain }) => {
          const address = await capability.wallet.receiveAddress(scope, chain)
          const result = await sendFromNode(
            node,
            capability,
            capability.assetIds(chain),
            { ...input, address },
            handOver,
          )

          await labelMove(capability, result.txid, 'withdraw')
          changed(scope)

          return result
        }),
      ),

    openChannel: (scope, { amount, announce, feeRate, idempotencyKey, minConf, rawAssetId }) =>
      keyedMove(scope, idempotencyKey, handOver =>
        withMovingNode(scope, async (node, { capability, chain }) => {
          const ids = capability.assetIds(chain)
          const isNative = rawAssetId === ids.nativeRawAssetId

          baseUnitsOf(capability, amount)

          if (!isNative && (minConf !== undefined || feeRate !== undefined)) {
            throw new LightningError(
              'invalid-request',
              'Minimum confirmations and fee rate apply to native channels only.',
            )
          }

          if (!isNative) {
            const { feeBalance } = await node.funds()

            if (BigInt(feeBalance) < BigInt(ASSET_CHANNEL_MIN_FEE_BALANCE)) {
              throw new LightningError(
                'invalid-state',
                'An asset channel needs a larger fee balance.',
              )
            }
          }

          const swap = await node.swapService()

          if (!swap) {
            throw new LightningError('not-found', 'The service has no swap node to open with.')
          }

          await node.connectPeer({ address: swap.address, nodeId: swap.nodeId })

          const opened = await handOver(() =>
            node.openChannel({
              amount,
              announce,
              peerId: swap.nodeId,
              providerAssetId: ids.toProvider(rawAssetId),
              ...(minConf !== undefined && { minConf }),
              ...(feeRate !== undefined && { feeRate }),
            }),
          )

          changed(scope)

          return opened
        }),
      ),

    async activity(scope, cursor, { rawAssetId = null, walletEntries = 'lightning' } = {}) {
      const lightning = await lightningActivity(scope)
      const { capability, chain } = await requireContext(scope)

      return mergeActivityPage({
        cursor,
        lightning,
        loadWalletPage: walletCursor =>
          capability.wallet.activityPage(scope, chain, walletCursor, rawAssetId),
        showsWalletEntry:
          walletEntries === 'all'
            ? () => true
            : entry => entry.label?.origin === LIGHTNING_LABEL_ORIGIN,
      })
    },

    advanced: {
      channels: scope =>
        withNode(scope, async (node, { capability, chain }) => {
          const ids = capability.assetIds(chain)
          const [open, closed] = await Promise.all([node.channels(), node.closedChannels()])
          const peers = [...new Set(open.map(channel => channel.peerId))]
          // Aliases are best-effort, as in light-app: an unknown one shows none.
          const aliases = new Map(
            await Promise.all(
              peers.map(
                async peer => [peer, await node.nodeAlias(peer).catch(() => null)] as const,
              ),
            ),
          )

          return {
            closed,
            open: open.map(({ providerAssetId, ...channel }) => ({
              ...channel,
              peerAlias: aliases.get(channel.peerId) ?? null,
              rawAssetId: ids.toRaw(providerAssetId),
            })),
          }
        }),

      closeChannel: (scope, channelId) =>
        serially(scope, () =>
          withMovingNode(scope, async node => {
            const closed = await node.closeChannel(channelId)

            changed(scope)

            return closed
          }),
        ),

      node: scope => withNode(scope, node => node.info()),

      swapService: scope => withNode(scope, node => node.swapService()),

      nodeReceiveAddress: (scope, rawAssetId) =>
        withNode(scope, (node, { capability, chain }) =>
          nodeAddressFor(node, capability.assetIds(chain), rawAssetId),
        ),

      nodeSend: (scope, { idempotencyKey, ...input }) =>
        keyedMove(scope, idempotencyKey, handOver =>
          withMovingNode(scope, async (node, { capability, chain }) => {
            const result = await sendFromNode(
              node,
              capability,
              capability.assetIds(chain),
              input,
              handOver,
            )

            changed(scope)

            return result
          }),
        ),

      utxos: scope =>
        withNode(scope, async (node, { capability, chain }) => {
          const ids = capability.assetIds(chain)

          return (await node.utxos()).map(({ providerAssetId, ...utxo }) => ({
            ...utxo,
            rawAssetId: ids.toRaw(providerAssetId),
          }))
        }),

      nodeHistory: scope =>
        withNode(scope, async (node, { capability, chain }) => {
          const ids = capability.assetIds(chain)
          const [lightning, assets] = await Promise.all([
            node.transactions(),
            node.assetTransactions(),
          ])
          const byTxid = new Map<string, LightningNodeTransaction>()

          for (const { blockHeight, inputs, outputs, txid } of lightning) {
            byTxid.set(txid, {
              assets: null,
              blockHeight,
              lightning: { inputs, outputs },
              time: null,
              txid,
            })
          }

          for (const { amounts, blockHeight, fee, outputs, time, txid } of assets) {
            const known = byTxid.get(txid)

            byTxid.set(txid, {
              assets: {
                amounts: amounts.map(({ amount, providerAssetId }) => ({
                  amount,
                  rawAssetId: ids.toRaw(providerAssetId),
                })),
                fee,
                outputs: outputs.map(({ address, amount, providerAssetId }) => ({
                  address,
                  amount,
                  rawAssetId: ids.toRaw(providerAssetId),
                })),
              },
              blockHeight: known?.blockHeight ?? blockHeight,
              lightning: known?.lightning ?? null,
              time,
              txid,
            })
          }

          // Unconfirmed first, then the newest block first.
          const heightOf = (transaction: LightningNodeTransaction) =>
            transaction.blockHeight ?? Number.POSITIVE_INFINITY

          return [...byTxid.values()].sort((a, b) => heightOf(b) - heightOf(a))
        }),

      async routeCheck(scope, input) {
        readMsat(input.amount, 'Amount')
        readMsat(input.maxFee, 'Maximum fee')

        return withNode(scope, node => node.routes(input))
      },

      feeBalance: scope =>
        withNode(scope, async node => ({
          assetChannelMinimum: ASSET_CHANNEL_MIN_FEE_BALANCE,
          balance: (await node.funds()).feeBalance,
        })),

      topUpFeeBalance: (scope, { amount, feeRate, idempotencyKey }) =>
        keyedMove(scope, idempotencyKey, handOver =>
          withMovingNode(scope, async (node, { capability }) => {
            baseUnitsOf(capability, amount)

            const address = await node.newAssetAddress()
            const result = await handOver(() =>
              node.withdraw({
                address,
                amount,
                ...(feeRate !== undefined && { feeRate }),
              }),
            )

            changed(scope)

            return result
          }),
        ),

      async faucet(scope, rawAssetId) {
        await requireTestNetwork(scope)

        return withNode(scope, (node, { capability, chain }) =>
          node.faucet(capability.assetIds(chain).toProvider(rawAssetId)),
        )
      },

      async claimFaucet(scope, rawAssetId) {
        await requireTestNetwork(scope)

        return serially(scope, () =>
          withNode(scope, async (node, { capability, chain }) => {
            const providerAssetId = capability.assetIds(chain).toProvider(rawAssetId)

            try {
              const claim = await node.claimFaucet(providerAssetId)

              changed(scope)

              return { claim, status: 'claimed' as const }
            } catch (error) {
              // Credentials rejected even after renewal, or anything else not the provider's
              // answer, is no refusal.
              if (!isLightningError(error) || error.code === 'credentials') throw error

              // The refusal may be a wait, an empty faucet, or a faucet turned off: the faucet
              // read again says which. Unreadable too, the refusal stands as the failure.
              const faucet = await node.faucet(providerAssetId).catch(() => {
                throw error
              })

              return { code: error.code, faucet, status: 'refused' as const }
            }
          }),
        )
      },
    },
  }

  return {
    async purgeAccount(accountGroupId) {
      sessions.dropAccount(accountGroupId)
      pending.removeAccount(accountGroupId)
      unresolved.removeAccount(accountGroupId)
      moves.removeAccount(accountGroupId)
      await Promise.all([
        records.removeAccount(accountGroupId),
        ...chainGroups.flatMap(group =>
          group.lightning ? [group.lightning.client.forgetAccount(accountGroupId)] : [],
        ),
      ])
    },
    service,
  }
}

/**
 * Makes a keyed move's money call. A failure for which `outcomeUnknown` holds (default: the
 * provider's `transport` and `unavailable`) leaves the money possibly moved.
 */
type HandOver = <R>(
  call: () => Promise<R>,
  outcomeUnknown?: (error: unknown) => boolean,
) => Promise<R>

type FinalPaymentResult = Exclude<PaymentResult, { status: 'pending' }>

/** A provider failure after which a call may or may not have taken effect. */
function isProviderOutcomeUnknown(error: unknown): boolean {
  return isLightningError(error, 'transport') || isLightningError(error, 'unavailable')
}

/** The node's final outcome of one attempt; null while pending or without the preimage yet. */
function finalResultOf(payment: ProviderPayment): FinalPaymentResult | null {
  const { fee, paymentHash, preimage, status } = payment

  if (status === 'failed') return { code: 'payment-failed', paymentHash, status }
  if (status === 'complete' && preimage !== null) return { fee, paymentHash, preimage, status }

  return null
}

/**
 * The node's final outcome of a payment hash over its attempts: complete once one completed,
 * failed once every one failed, else null (none, or one still pending).
 */
function reportedOutcome(attempts: readonly ProviderPayment[]): FinalPaymentResult | null {
  const outcomes = attempts.map(finalResultOf)
  const complete = outcomes.find(outcome => outcome?.status === 'complete')

  if (complete) return complete

  const [first] = outcomes

  return first && outcomes.every(outcome => outcome?.status === 'failed') ? first : null
}

/**
 * Pays on the node. The provider answers only a success (xpay): a payment it rejected that the
 * node lists as failed is `failed`; any other rejection stands.
 */
async function payOnNode(
  node: LightningNode,
  input: ProviderPayInput,
  paymentHash: string,
): Promise<PaymentResult> {
  try {
    return await node.pay(input)
  } catch (error) {
    if (
      !isLightningError(error) ||
      isProviderOutcomeUnknown(error) ||
      error.code === 'credentials'
    ) {
      throw error
    }

    // Unreadable, the list says nothing: the rejection stands.
    const attempts = await node.payments({ paymentHash }).catch(() => {
      throw error
    })
    const outcome = reportedOutcome(attempts)

    if (outcome?.status !== 'failed') throw error

    return outcome
  }
}

/** A request as an asset payment pays it; a BOLT11 so paid needs a fixed amount. */
function assetPayableOf(request: PayableRequest): ProviderAssetPayable {
  if (request.kind === 'asset-invoice') return { kind: 'asset-invoice', wrapped: request.wrapped }

  if (request.kind === 'bolt12') {
    throw new LightningError('invalid-request', 'A BOLT12 request pays in the native asset only.')
  }

  if (request.amount === null) {
    throw new LightningError('invalid-request', 'Paying with another asset needs a fixed amount.')
  }

  return {
    amount: request.amount,
    kind: 'bolt11',
    paymentHash: request.paymentHash,
    request: request.request,
  }
}

type AssetTotals = {
  providerAssetId: string
  channelStates: ProviderChannel['state'][]
  inChannels: bigint
  moving: bigint
  onNode: bigint
  /** The unconfirmed part of `onNode`. */
  arriving: bigint
  /** The confirmed part of `onNode` not being spent. */
  onNodeConfirmed: bigint
  canSend: bigint
  canReceive: bigint
}

/**
 * Per asset in `supported` (in its order) or the node holds anything of: our side of channels by
 * state, on-chain funds.
 */
function perAsset(
  funds: NodeFunds,
  channels: readonly ProviderChannel[],
  supported: readonly string[] = [],
): AssetTotals[] {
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
        onNode: 0n,
        onNodeConfirmed: 0n,
        providerAssetId,
      }
      totals.set(providerAssetId, row)
    }

    return row
  }

  for (const providerAssetId of supported) totalsOf(providerAssetId)

  for (const output of funds.outputs) {
    const row = totalsOf(output.providerAssetId)

    row.onNode += BigInt(output.amount)
    if (!output.confirmed) row.arriving += BigInt(output.amount)
    else if (!output.reserved) row.onNodeConfirmed += BigInt(output.amount)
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
