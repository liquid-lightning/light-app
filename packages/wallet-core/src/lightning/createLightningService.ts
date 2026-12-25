import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainRecord } from '../chains/ChainRecord'
import type { Clock, CryptoPort, Logger, WalletEvents } from '../ports'
import { createKeyedSerialQueue } from '../shared/keyedSerialQueue'
import type { AssetId } from '../wallet/types'
import { mergeActivityPage, type MergedActivityPage, sortLightningActivity } from './activityMerge'
import { createBolt12Payments } from './bolt12Payments'
import type { LightningAssetIds } from './chainAdapter'
import {
  type ChainLightning,
  chainLightningOf,
  type LightningFamilies,
  type ScopeContext,
  servesChain,
} from './chainLightning'
import {
  type CreateInvoiceInput,
  type FaucetClaimResult,
  type LightningActivityItem,
  type LightningActivityOptions,
  type LightningAsset,
  type LightningAvailability,
  type LightningBalances,
  type LightningChannels,
  type LightningFaucet,
  type LightningFeeBalance,
  type LightningInvoice,
  type LightningNode,
  type LightningNodeHistoryEntry,
  type LightningNodeInfo,
  type LightningNodeTransaction,
  type LightningOperation,
  type LightningPaymentDetail,
  type LightningProviderClient,
  type LightningScope,
  type LightningStatus,
  type LightningUtxo,
  type LightningWalletAction,
  type NodeFunds,
  type NodeSendInput,
  type OnChainMoveResult,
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
} from './contract'
import { isLightningError, LightningError } from './errors'
import { createKeyedMoves } from './keyedMoves'
import { readMsat } from './msat'
import {
  ASSET_CHANNEL_MIN_FEE_BALANCE,
  type HandOver,
  isProviderOutcomeUnknown,
  nodeAddressFor,
  sendFromNode,
} from './nodeFunds'
import { historyEntryOf, nodeActivityOf, readNodeHistory } from './nodeHistory'
import type { LightningNodeRecord, LightningNodeRecords } from './nodeRecords'
import { createNodeSessions } from './nodeSessions'
import { createNodeWatch } from './nodeWatch'
import {
  createLightningOperations,
  type LightningOperations,
  type OperationTimer,
} from './operations/createLightningOperations'
import type { LightningOperationRecords } from './operations/operationRecords'
import { looksLikeRequest, readPaymentInput } from './paymentInput'
import { createPendingPayments, type PendingPayment } from './pendingPayments'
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
  /**
   * The app went to the background: closes connections, except one with a payment in flight, and
   * leaves operations where they are.
   */
  suspend: () => void
  /**
   * The app is back: operations go on, as after an unlock. Resolves once each was taken as far as
   * it goes now.
   */
  resume: () => Promise<void>

  assets: (scope: LightningScope) => Promise<LightningAsset[]>
  balances: (scope: LightningScope) => Promise<LightningBalances>

  parsePaymentInput: (scope: LightningScope, text: string) => Promise<PaymentInput>
  /**
   * Whether the text looks like a Lightning request of the chain, Lightning enabled there or not:
   * what to turn it on for. False on a chain without Lightning.
   */
  looksLikeRequest: (scope: LightningScope, text: string) => Promise<boolean>
  createInvoice: (scope: LightningScope, input: CreateInvoiceInput) => Promise<LightningInvoice>
  invoice: (scope: LightningScope, paymentHash: string) => Promise<LightningInvoice>
  /** Created invoices, every status, newest first. */
  invoices: (scope: LightningScope) => Promise<LightningInvoice[]>
  /** What paying `request` with another asset costs; a BOLT11 needs a fixed amount, a BOLT12 cannot. */
  quotePayment: (scope: LightningScope, input: QuotePaymentInput) => Promise<PaymentQuote>
  /**
   * Pays `request` with `fromAssetId` (null = Automatic). A key repeats its first payment. An
   * unknown outcome is `pending` (never `failed`); `payment` and `activity` resolve it from the
   * node. A BOLT12 request has no payment hash before it is paid: `activity` lists it as a
   * `bolt12-payment` from the start until the node lists it, and an unknown outcome rejects
   * instead (`isLightningOutcomeUnknown`), the key keeps rejecting so it never pays twice, and a
   * new key for the same request rejects with `invalid-state` until the node lists a final
   * payment of the request or `clearUnresolvedPayment` clears it. Emits `lightningChanged` when
   * the call starts and once the payment resolves (complete, failed or pending).
   */
  pay: (scope: LightningScope, input: PayInput) => Promise<PaymentResult>
  /**
   * Lets a new key pay the BOLT12 `request` again after a payment of it whose outcome is unknown
   * (the user checked the node's activity), and drops that payment's `bolt12-payment` row. The
   * old key keeps rejecting.
   */
  clearUnresolvedPayment: (scope: LightningScope, request: string) => void
  payment: (scope: LightningScope, paymentHash: string) => Promise<LightningPaymentDetail>

  /** Moves between the wallet, the node and its channels. Each emits `lightningChanged` as it goes. */
  operations: LightningOperations
  /**
   * Lightning activity (payments and BOLT12 payments not listed yet, pending first; paid
   * invoices; channel openings and closings; the node's other on-chain transactions) merged with
   * every wallet transaction, a page at a time; `cursor` is the previous page's `nextCursor`,
   * read with the same `options`.
   */
  activity: (
    scope: LightningScope,
    cursor: string | null,
    options?: LightningActivityOptions,
  ) => Promise<MergedActivityPage>

  advanced: {
    channels: (scope: LightningScope) => Promise<LightningChannels>
    node: (scope: LightningScope) => Promise<LightningNodeInfo>
    /** The provider's node every channel opens with; null when the service has none. */
    swapService: (scope: LightningScope) => Promise<SwapService | null>
    /** A fresh node address for the asset: the Lightning wallet's or the asset wallet's. */
    nodeReceiveAddress: (scope: LightningScope, assetId: string) => Promise<string>
    /**
     * Sends node funds to any address. A key returns its first send; one of unknown outcome
     * rejects again rather than sending twice. An issued asset needs a fee balance above zero
     * (`invalid-state`). Emits `lightningChanged`.
     */
    nodeSend: (scope: LightningScope, input: NodeSendInput) => Promise<OnChainMoveResult>
    utxos: (scope: LightningScope) => Promise<LightningUtxo[]>
    /**
     * The node's on-chain transactions, both wallets merged by txid, unconfirmed then newest
     * first, each with what it did.
     */
    nodeHistory: (scope: LightningScope) => Promise<LightningNodeHistoryEntry[]>
    routeCheck: (scope: LightningScope, input: RouteCheckInput) => Promise<RouteCheck>
    feeBalance: (scope: LightningScope) => Promise<LightningFeeBalance>
    /** Test networks only (`not-available` elsewhere). */
    faucet: (scope: LightningScope, assetId: string) => Promise<LightningFaucet>
    /**
     * Test networks only. A refused claim reads the faucet again and returns it with the code.
     * Emits `lightningChanged` after a claim.
     */
    claimFaucet: (scope: LightningScope, assetId: string) => Promise<FaucetClaimResult>
  }
}

export type LightningServiceDependencies = {
  /** The wallet's Lightning provider, shared by every family. */
  client: LightningProviderClient
  families: LightningFamilies
  /** Every chain the wallet knows. Rejects while locked. */
  listChains: () => Promise<readonly ChainRecord[]>
  records: LightningNodeRecords
  operationRecords: LightningOperationRecords
  /** Paces the operations under way; default `setTimeout`. */
  operationTimer?: OperationTimer
  clock: Clock
  crypto: Pick<CryptoPort, 'randomUUID'>
  events: WalletEvents
  logger: Logger
  /** The session's lock (and reset) announcement. */
  onLocked: (listener: () => void) => () => void
  /** The session's unlock (and creation) announcement. */
  onUnlocked: (listener: () => void) => () => void
  /** The node paid the account's wallet: its balance on chain is to be read again. */
  outdateBalance: (scope: LightningScope) => void
}

export function createLightningService({
  client,
  clock,
  crypto,
  events,
  families,
  listChains,
  logger,
  onLocked,
  onUnlocked,
  operationRecords,
  operationTimer,
  outdateBalance,
  records,
}: LightningServiceDependencies): {
  service: LightningService
  /** Drops what Lightning keeps of a removed account group (records, connections, payments). */
  purgeAccount: (accountGroupId: AccountGroupId) => Promise<void>
  /**
   * The scope's Lightning when the account enabled it on a chain the provider serves, with the
   * chain's native asset and the provider's id of the current node; null elsewhere. Reads only
   * what the phone keeps, never the node.
   */
  enabledChain: (
    scope: LightningScope,
  ) => Promise<{ nativeAssetId: AssetId; nodeId: string } | null>
  /** Whether the provider runs Lightning on `chain`, for any account. */
  servesChain: (chain: ChainRecord) => boolean
  /** The node-key messages the dapp methods sign and check; the app has no use for them. */
  messages: {
    sign: (scope: LightningScope, message: string) => Promise<string>
    check: (
      scope: LightningScope,
      input: { message: string; signature: string; pubkey: string | null },
    ) => Promise<{ verified: boolean; pubkey: string }>
  }
} {
  const log = logger.child({ module: 'lightning' })
  const sessions = createNodeSessions()
  const pending = createPendingPayments()
  const bolt12 = createBolt12Payments()
  const moves = createKeyedMoves()
  const serial = createKeyedSerialQueue()

  // Keyed moves stay through a lock: a key whose money moved, or may have, must not move again
  // after the unlock.
  onLocked(() => {
    operationRunner.pause()
    sessions.release()
    watch.clear()
  })
  onUnlocked(() => void operationRunner.resume())

  /** Runs node and wallet moves of the scope one at a time. */
  const serially = <T>(scope: LightningScope, task: () => Promise<T>): Promise<T> =>
    serial.run(`${scope.accountGroupId}::${scope.chainId}`, task)

  /**
   * A money move under its idempotency key, one at a time per scope. `move` makes the call that
   * moves money through `handOver`; a failure after it that leaves the outcome unknown keeps the
   * key bound, since the money may have moved. Any other failure frees the key.
   */
  const keyedMove = async <T>(
    scope: LightningScope,
    idempotencyKey: string,
    move: (handOver: HandOver) => Promise<T>,
  ): Promise<T> => {
    if (!idempotencyKey) throw new LightningError('invalid-request', 'Missing idempotency key')

    let isHandedOver = false
    const handOver: HandOver = call => {
      isHandedOver = true

      return call()
    }

    return moves.run(
      scope,
      idempotencyKey,
      () => serially(scope, () => move(handOver)),
      error => isHandedOver && isProviderOutcomeUnknown(error),
    )
  }

  /** The scope's chain's Lightning side; null when its family offers none. */
  const contextOf = async (scope: LightningScope): Promise<ChainLightning | null> => {
    const chain = (await listChains()).find(candidate => candidate.id === scope.chainId)

    if (!chain) throw new LightningError('not-available', `Unknown chain: ${scope.chainId}`)

    return chainLightningOf(families, client, scope, chain)
  }

  /** The context of a chain with a Lightning network the provider serves. */
  const servedContext = (context: ChainLightning | null): ScopeContext | null =>
    context?.network && context.served ? { ...context, network: context.network } : null

  const requireContext = async (scope: LightningScope): Promise<ScopeContext> => {
    const context = servedContext(await contextOf(scope))

    if (!context) {
      throw new LightningError('not-available', 'No Lightning service serves this chain.')
    }

    return context
  }

  /** Tells the app; after a move its result stands, so a failing listener is only logged. */
  const changed = (scope: LightningScope): void => {
    watch.told(scope)

    try {
      events.emit('lightningChanged', {
        accountGroupId: scope.accountGroupId,
        chainId: scope.chainId,
      })
    } catch (error) {
      log.warn('A lightningChanged listener failed', { error })
    }
  }
  const watch = createNodeWatch(changed)

  /** Labels a wallet transaction of a move that happened; its result stands without the label. */
  const labelMove = async (
    context: ScopeContext,
    txid: string,
    action: LightningWalletAction,
  ): Promise<void> => {
    try {
      await context.wallet.label(txid, action)
    } catch (error) {
      log.warn('Labelling a Lightning wallet transaction failed', { action, error, txid })
    }
  }

  /**
   * Keeps the node's channel backups in its record (T12): after the node first runs (enable,
   * recover, re-create) and after a channel opens or closes. Best effort: what called it stands
   * without them and the previous backup stays; without the emergency-recover file the static
   * backups are kept alone.
   */
  const storeBackup = async (scope: LightningScope, node: LightningNode): Promise<void> => {
    try {
      const staticBackup = await node.staticBackup()
      const emergencyRecover = await node.emergencyRecoverData().catch((error: unknown) => {
        log.warn('Reading the node emergency-recover data failed', { error })

        return null
      })

      await records.update(scope, current => ({
        ...current,
        backup: { at: clock.now(), emergencyRecover, staticBackup },
      }))
    } catch (error) {
      log.warn('Keeping the node channel backup failed', { error })
    }
  }

  const requireRecord = async (scope: LightningScope): Promise<LightningNodeRecord> => {
    const record = await records.current(scope)

    if (!record) throw new LightningError('not-enabled', 'Lightning is not on for this account.')

    return record
  }

  const openNode = (
    scope: LightningScope,
    context: ScopeContext,
    record: LightningNodeRecord,
  ): Promise<LightningNode> =>
    // The node changes only through enable and re-create, which drop the session.
    sessions.node(scope, record.providerNodeId, async () =>
      watch.watching(scope, await client.connect(scope, context.assetIds().providerNative)),
    )

  /** Leaves the scope's node: its connection, and what it held. */
  const leaveNode = (scope: LightningScope): void => {
    sessions.drop(scope)
    watch.forget(scope)
  }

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
    run: (node: LightningNode, context: ScopeContext, providerNodeId: string) => Promise<T>,
  ): Promise<T> =>
    withNode(scope, async (node, context, { providerNodeId }) => {
      await requireRunning(scope, node)

      return sessions.holding(scope, () => run(node, context, providerNodeId))
    })

  const operationRunner = createLightningOperations({
    changed,
    clock,
    events,
    labelMove,
    logger: log,
    outdateBalance,
    records: operationRecords,
    serially,
    storeBackup,
    timer: operationTimer,
    withMovingNode,
    withNode: (scope, run) =>
      withNode(scope, (node, context, { providerNodeId }) => run(node, context, providerNodeId)),
  })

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
        return { custody: record.custody, state: 'asleep' }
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

      if (record.backup === null) await storeBackup(scope, node)

      const [funds, channels] = await Promise.all([node.funds(), node.channels()])
      const ids = context.assetIds()
      const assets = perAsset(funds, channels).map(row => ({
        canReceive: row.canReceive.toString(),
        canSend: row.canSend.toString(),
        assetId: ids.toWallet(row.providerAssetId),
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

  const passiveStatus = async (scope: LightningScope): Promise<LightningStatus> => {
    let seen: LightningNodeRecord | null = null

    try {
      const record = await requireRecord(scope)

      seen = record

      const { phase } = await client.summary(scope)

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
      assetId: ids.toWallet(invoice.providerAssetId),
      received: invoice.received,
      shareText: invoice.wrapped ?? request,
      status: invoice.status,
    }
  }

  /**
   * The node's payment, with the description it was started with on this phone when the node
   * stores none (xpay does not; a BOLT12's is the offer's).
   */
  const paymentOf = (
    scope: LightningScope,
    ids: LightningAssetIds,
    { providerAssetId, ...payment }: ProviderPayment,
  ): LightningPaymentDetail => ({
    ...payment,
    assetId: ids.toWallet(providerAssetId),
    description:
      payment.description ??
      pending.descriptionOf(scope, payment.paymentHash) ??
      bolt12.descriptionOf(scope, payment),
    routing:
      payment.status === 'pending' &&
      (pending.routing(scope, payment.paymentHash) ||
        (payment.bolt12 !== null && bolt12.isRouting(scope, payment.bolt12))),
  })

  /** The node's on-chain history. */
  const loadNodeHistory = async (node: LightningNode, ids: LightningAssetIds) => {
    const [transactions, assetTransactions, utxos] = await Promise.all([
      node.transactions(),
      node.assetTransactions(),
      node.utxos(),
    ])

    return readNodeHistory(ids, { assetTransactions, transactions, utxos })
  }

  /** Per scope and txid: the time first estimated for a node transaction the asset wallet does not date. */
  const estimatedAt = new Map<string, number>()

  /**
   * When each node transaction happened. As light-app dates one the asset wallet does not: back
   * from now by its depth. Kept from the first read, so pages and polls see one time.
   */
  const transactionDates = (scope: LightningScope, blockIntervalSecs: number, tip: number) => {
    const now = clock.now()

    return ({ blockHeight, time, txid }: LightningNodeTransaction): number => {
      if (time !== null) return time

      const key = `${scope.accountGroupId}::${scope.chainId}::${txid}`
      const known = estimatedAt.get(key)

      if (known !== undefined) return known

      const at =
        blockHeight === null ? now : now - Math.max(0, tip - blockHeight) * blockIntervalSecs * 1000

      estimatedAt.set(key, at)

      return at
    }
  }

  /** A test network's scope context; faucets exist on test networks only. */
  const requireTestNetwork = async (scope: LightningScope): Promise<void> => {
    const { network } = await requireContext(scope)

    if (!network.isTestNetwork) {
      throw new LightningError('not-available', 'Faucets exist on test networks only.')
    }
  }

  /**
   * Payments and BOLT12 payments not listed yet (pending first), paid invoices, and the node's
   * on-chain transactions, newest first.
   */
  const lightningActivity = (scope: LightningScope): Promise<LightningActivityItem[]> =>
    withNode(scope, async (node, context) => {
      const ids = context.assetIds()
      const [payments, invoices, history, info] = await Promise.all([
        node.payments(),
        node.invoices(),
        loadNodeHistory(node, ids),
        node.info(),
      ])

      reconcile(
        scope,
        payments,
        pending.pending(scope).map(started => started.paymentHash),
      )

      const reported = new Set(payments.map(payment => payment.paymentHash))
      const reportedBolt12 = new Set(payments.flatMap(payment => payment.bolt12 ?? []))
      const atOf = transactionDates(scope, context.network.blockIntervalSecs, info.blockHeight)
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
        // A BOLT12 invoice paid as is: the node's row stands for it once listed.
        ...bolt12
          .live(scope)
          .filter(payment => !reportedBolt12.has(payment.request))
          .map(({ createdAt, ...payment }) => ({
            at: createdAt,
            kind: 'bolt12-payment' as const,
            payment: { ...payment, assetId: ids.native, createdAt },
          })),
        ...invoices
          .filter(invoice => invoice.status === 'paid')
          .map(invoice => ({
            at: invoice.paidAt ?? invoice.createdAt ?? 0,
            invoice: invoiceOf(ids, invoice),
            kind: 'invoice' as const,
          })),
        ...history.transactions.flatMap(transaction => {
          const activity = nodeActivityOf(transaction, history, ids.native)

          return activity
            ? [{ activity, at: atOf(transaction), kind: 'node-transaction' as const }]
            : []
        }),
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
    for (const request of bolt12.unresolved(scope)) {
      const outcome = reportedOutcome(payments.filter(payment => payment.bolt12 === request))

      if (outcome) bolt12.resolve(scope, request, outcome.paymentHash)
    }
  }

  const service: LightningService = {
    async availability(scope) {
      const context = servedContext(await contextOf(scope))

      return context
        ? { available: true, isTestNetwork: context.network.isTestNetwork }
        : { available: false, reason: 'no-service-for-chain' }
    },

    async status(scope, mode) {
      const context = servedContext(await contextOf(scope))

      if (!context || !(await records.current(scope))) return { state: 'off' }

      return mode === 'active' ? activeStatus(scope, context) : passiveStatus(scope)
    },

    async enable(scope) {
      const context = await requireContext(scope)
      const previous = await records.current(scope)
      const attached = await client.attach(scope)
      const known = previous?.providerNodeId === attached.providerNodeId ? previous : null

      // Written before anything else talks to the node: a later failure leaves a usable record.
      await records.put({
        accountGroupId: scope.accountGroupId,
        backup: known?.backup ?? null,
        chainId: scope.chainId,
        custody: client.custody,
        derivation: attached.derivation,
        enabledAt: known?.enabledAt ?? clock.now(),
        lnNodeId: known?.lnNodeId ?? null,
        provider: client.provider,
        providerNodeId: attached.providerNodeId,
        role: 'current',
      })
      leaveNode(scope)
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

      const created = await client.recreate(scope)

      await records.update(scope, current => ({
        ...current,
        backup: null,
        lnNodeId: null,
        providerNodeId: created.providerNodeId,
      }))
      leaveNode(scope)
      changed(scope)

      return activeStatus(scope, context)
    },

    suspend() {
      operationRunner.pause()
      sessions.release()
    },

    resume: operationRunner.resume,

    assets: scope =>
      withNode(scope, async (node, context) => {
        const ids = context.assetIds()

        return (await node.assets()).map(({ price, providerAssetId, ...asset }) => ({
          ...asset,
          price: price && {
            feeBase: price.feeBase,
            fromAssetId: ids.toWallet(price.fromProviderAssetId),
            ratePpm: price.ratePpm,
          },
          providerAssetId,
          assetId: ids.toWallet(providerAssetId),
        }))
      }),

    balances: scope =>
      withNode(scope, async (node, context) => {
        const ids = context.assetIds()
        // The operations first: a top-up landing meanwhile is then on the node, not lost.
        const operations = await operationRunner.operations.list(scope)
        const [funds, channels, assets] = await Promise.all([
          node.funds(),
          node.channels(),
          node.assets(),
        ])
        const supported = assets.map(asset => asset.providerAssetId)
        const withArriving = {
          ...funds,
          outputs: [...funds.outputs, ...arrivingTopUps(operations, ids, funds)],
        }

        return {
          assets: perAsset(withArriving, channels, supported).map(row => ({
            canReceive: row.canReceive.toString(),
            canSend: row.canSend.toString(),
            inChannels: row.inChannels.toString(),
            moving: row.moving.toString(),
            onNode: row.onNode.toString(),
            onNodeConfirmed: row.onNodeConfirmed.toString(),
            assetId: ids.toWallet(row.providerAssetId),
          })),
          feeBalance: funds.feeBalance,
        }
      }),

    // Addresses are read without the node; only a Lightning request reaches it, to decode.
    async parsePaymentInput(scope, text) {
      const context = await contextOf(scope)

      if (!context?.network) {
        throw new LightningError('not-available', 'This chain has no Lightning side.')
      }

      const ids = context.assetIds()

      return readPaymentInput(text, {
        decode: request => withNode(scope, node => node.decode(request)),
        ids,
        invoicePrefix: context.network.invoicePrefix,
        readAddress: context.readAddress,
        readAssetInvoice: value => client.readAssetInvoice(value, ids.providerNative),
        uriSchemes: context.uriSchemes,
      })
    },

    async looksLikeRequest(scope, text) {
      const context = await contextOf(scope)

      if (!context?.network) return false

      const ids = context.assetIds()

      return looksLikeRequest(text, {
        invoicePrefix: context.network.invoicePrefix,
        readAssetInvoice: value => client.readAssetInvoice(value, ids.providerNative),
        uriSchemes: context.uriSchemes,
      })
    },

    createInvoice: (scope, { amount, description, options, assetId }) =>
      withNode(scope, async (node, context) => {
        const ids = context.assetIds()
        const isNative = assetId === ids.native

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
            providerAssetId: ids.toProvider(assetId),
          }),
        )
      }),

    invoice: (scope, paymentHash) =>
      withNode(scope, async (node, context) => {
        const [invoice] = await node.invoices({ paymentHash })

        if (!invoice) throw new LightningError('not-found', 'No invoice with this payment hash.')

        return invoiceOf(context.assetIds(), invoice)
      }),

    invoices: scope =>
      withNode(scope, async (node, context) => {
        const ids = context.assetIds()

        return (await node.invoices())
          .map(invoice => invoiceOf(ids, invoice))
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      }),

    quotePayment: (scope, { fromAssetId, request }) =>
      withNode(scope, async (node, context) => {
        const ids = context.assetIds()
        const requestAsset = request.kind === 'asset-invoice' ? request.assetId : ids.native
        // The request's own asset prices with the provider's first pair, as no choice does.
        const from =
          fromAssetId === undefined || fromAssetId === null || fromAssetId === requestAsset
            ? null
            : ids.toProvider(fromAssetId)
        const quote = await node.quote({
          fromProviderAssetId: from,
          payable: assetPayableOf(request),
        })

        return {
          feeBase: quote.feeBase,
          fromAssetId: ids.toWallet(quote.fromProviderAssetId),
          ratePpm: quote.ratePpm,
          tiers: quote.tiers,
        }
      }),

    async pay(scope, { amount, fromAssetId, idempotencyKey, options, request, tier }) {
      if (!idempotencyKey) throw new LightningError('invalid-request', 'Missing idempotency key')

      const ids = (await requireContext(scope)).assetIds()
      const nativePayment =
        request.kind !== 'asset-invoice' && (fromAssetId === null || fromAssetId === ids.native)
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
            if (bolt12.isUnresolved(scope, request.request)) {
              // The node may list it by now.
              reconcile(scope, await node.payments(), [])

              if (bolt12.isUnresolved(scope, request.request)) {
                throw new LightningError(
                  'invalid-state',
                  'A payment of this request may have gone out; its outcome is unknown.',
                )
              }
            }

            // Listed live, as light-app's payments in flight, until the node lists it.
            const live = bolt12.start(scope, {
              amount: request.amount ?? amount ?? null,
              createdAt: clock.now(),
              description: request.description,
              request: request.request,
            })

            changed(scope)

            try {
              const paid = await handOver(() => node.pay(providerInput))

              live.answered(paid.paymentHash)

              return paid
            } catch (error) {
              if (isProviderOutcomeUnknown(error)) live.unknown()
              else live.failed()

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
          fromProviderAssetId: fromAssetId === null ? null : ids.toProvider(fromAssetId),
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
              assetId: request.kind === 'bolt11' ? ids.native : request.assetId,
            },
            () => sessions.holding(scope, () => payOnNode(node, providerInput, paymentHash)),
          )
        )
      })

      changed(scope)

      return result
    },

    clearUnresolvedPayment: (scope, request) => bolt12.clear(scope, request),

    payment: (scope, paymentHash) =>
      withNode(scope, async (node, context) => {
        const payments = await node.payments({ paymentHash })
        const [payment] = payments

        reconcile(scope, payments, [paymentHash])

        if (payment) return paymentOf(scope, context.assetIds(), payment)

        const started = pending.pending(scope).find(entry => entry.paymentHash === paymentHash)

        if (!started) throw new LightningError('not-found', 'No payment with this payment hash.')

        return startedPaymentOf(started)
      }),

    operations: operationRunner.operations,

    async activity(scope, cursor, { assetId = null } = {}) {
      // A single move is its one transaction, which its label names already.
      const operations = (await operationRunner.operations.list(scope)).filter(
        ({ kind }) => kind === 'open-channel' || kind === 'close-channel',
      )
      const lightning = await lightningActivity(scope)
      const context = await requireContext(scope)

      return mergeActivityPage({
        cursor,
        lightning: [
          ...lightning,
          ...operations.map(operation => ({
            at: operation.updatedAt,
            kind: 'operation' as const,
            operation,
          })),
        ],
        loadWalletPage: walletCursor => context.wallet.activityPage(walletCursor, assetId),
        walletTxids: await context.wallet.knownTxids(),
      })
    },

    advanced: {
      channels: scope =>
        withNode(scope, async (node, context) => {
          const ids = context.assetIds()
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
            open: open.map(({ fundingOutput: _, isSettled: __, providerAssetId, ...channel }) => ({
              ...channel,
              peerAlias: aliases.get(channel.peerId) ?? null,
              assetId: ids.toWallet(providerAssetId),
            })),
          }
        }),

      node: scope => withNode(scope, node => node.info()),

      swapService: scope => withNode(scope, node => node.swapService()),

      nodeReceiveAddress: (scope, assetId) =>
        withNode(scope, (node, context) => nodeAddressFor(node, context.assetIds(), assetId)),

      nodeSend: (scope, { idempotencyKey, ...input }) =>
        keyedMove(scope, idempotencyKey, handOver =>
          withMovingNode(scope, async (node, context) => {
            const result = await sendFromNode(node, context, input, handOver)

            changed(scope)

            return result
          }),
        ),

      utxos: scope =>
        withNode(scope, async (node, context) => {
          const ids = context.assetIds()

          return (await node.utxos()).map(({ providerAssetId, ...utxo }) => ({
            ...utxo,
            assetId: ids.toWallet(providerAssetId),
          }))
        }),

      nodeHistory: scope =>
        withNode(scope, async (node, context) => {
          const ids = context.assetIds()
          const [history, info] = await Promise.all([loadNodeHistory(node, ids), node.info()])
          const atOf = transactionDates(scope, context.network.blockIntervalSecs, info.blockHeight)

          return history.transactions.map(transaction => ({
            ...historyEntryOf(transaction, history, ids.native),
            at: atOf(transaction),
          }))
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

      async faucet(scope, assetId) {
        await requireTestNetwork(scope)

        return withNode(scope, (node, context) =>
          node.faucet(context.assetIds().toProvider(assetId)),
        )
      },

      async claimFaucet(scope, assetId) {
        await requireTestNetwork(scope)

        return serially(scope, () =>
          withNode(scope, async (node, context) => {
            const providerAssetId = context.assetIds().toProvider(assetId)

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
    async enabledChain(scope) {
      const context = servedContext(await contextOf(scope))
      const record = context ? await records.current(scope) : null

      if (!context || !record) return null

      return { nativeAssetId: context.assetIds().native, nodeId: record.providerNodeId }
    },
    messages: {
      check: (scope, input) => withNode(scope, node => node.checkMessage(input)),
      sign: (scope, message) => withNode(scope, node => node.signMessage(message)),
    },
    async purgeAccount(accountGroupId) {
      sessions.dropAccount(accountGroupId)
      watch.forgetAccount(accountGroupId)
      pending.removeAccount(accountGroupId)
      bolt12.removeAccount(accountGroupId)
      for (const key of [...estimatedAt.keys()]) {
        if (key.startsWith(`${accountGroupId}::`)) estimatedAt.delete(key)
      }
      moves.removeAccount(accountGroupId)
      await Promise.all([
        operationRunner.removeAccount(accountGroupId),
        records.removeAccount(accountGroupId),
        client.forgetAccount(accountGroupId),
      ])
    },
    service,
    servesChain: chain => servesChain(families, client, chain),
  }
}

/**
 * Top-ups on their way to the node that it does not list yet: the Lightning wallet shows an
 * incoming transaction only once confirmed, while the account's wallet already spent it.
 */
function arrivingTopUps(
  operations: readonly LightningOperation[],
  ids: LightningAssetIds,
  funds: NodeFunds,
): NodeFunds['outputs'] {
  const listed = new Set(funds.outputs.map(({ txid }) => txid))

  return operations.flatMap(({ steps }) =>
    steps.flatMap(({ amount, assetId, kind, status, txid }) =>
      kind === 'top-up' && status === 'sent' && amount && txid && !listed.has(txid)
        ? [
            {
              amount,
              confirmed: false,
              providerAssetId: ids.toProvider(assetId),
              reserved: false,
              txid,
            },
          ]
        : [],
    ),
  )
}

type FinalPaymentResult = Exclude<PaymentResult, { status: 'pending' }>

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

    // Being spent: the transaction's own outputs stand for what of it stays.
    if (output.reserved) continue

    row.onNode += BigInt(output.amount)
    if (output.confirmed) row.onNodeConfirmed += BigInt(output.amount)
    else row.arriving += BigInt(output.amount)
  }

  for (const channel of channels) {
    const row = totalsOf(channel.providerAssetId)

    row.channelStates.push(channel.state)

    // Live channels only: a closed channel's funds are back on chain.
    if (channel.state === 'normal') {
      row.inChannels += BigInt(channel.ours)
      row.canSend += BigInt(channel.spendable)
      row.canReceive += BigInt(channel.receivable)
    } else if (channel.state !== 'closed' && !channel.isSettled) {
      row.moving += BigInt(channel.ours)
    }
  }

  return [...totals.values()]
}
