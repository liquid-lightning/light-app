import type { AccountGroupId } from '../../accounts/account-registry/model/identifiers'
import type { Clock, Logger, WalletEvents } from '../../ports'
import { DEFAULT_FEE_SPEED } from '../../wallet/feeSpeeds'
import type { TransferReview } from '../../wallet/types'
import type { LightningAssetIds } from '../chainAdapter'
import type { ScopeContext } from '../chainLightning'
import type {
  CloseChannelInput,
  CloseChannelReview,
  FeeBalanceTopUpInput,
  LightningNode,
  LightningOperation,
  LightningScope,
  LightningWalletAction,
  MoveOperationInput,
  NodeFunds,
  NodeMoveInput,
  OpenChannelInput,
  OpenChannelPlan,
  WithdrawReview,
} from '../contract'
import { isLightningError, LightningError, type LightningErrorCode } from '../errors'
import {
  baseUnitsOf,
  isProviderOutcomeUnknown,
  type NodeMoney,
  onNodeOf,
  readNodeMoney,
  walletTransferOf,
} from '../nodeFunds'
import type {
  LightningOperationRecords,
  OperationRecord,
  OperationStepRecord,
  StepAttempt,
} from './operationRecords'
import {
  findSent,
  hasFunds,
  isSettled,
  mayHaveSent,
  returnedAmount,
  sendStep,
  type StepRun,
} from './operationSteps'
import {
  planOpenChannel,
  type PlannedStep,
  planSendFeeBalance,
  planWithdraw,
} from './planOperations'

/**
 * Moves of money between the wallet, the node and its channels, each kept with its steps in the
 * vault and carried on until done: after a restart, a lock or a lost answer. A step's money call
 * is made once: what finds it again is kept before it, and it is looked for, never repeated,
 * while it may have gone out.
 *
 * Starting one rejects when its first step moved nothing; later failures stop it (`stopped`).
 */
export type LightningOperations = {
  /** The scope's operations, newest first, done ones too. */
  list: (scope: LightningScope) => Promise<LightningOperation[]>
  planOpenChannel: (
    scope: LightningScope,
    input: Omit<OpenChannelInput, 'operationId'>,
  ) => Promise<OpenChannelPlan>
  /** The node's money first, the shortfall from the wallet, then the channel. */
  openChannel: (scope: LightningScope, input: OpenChannelInput) => Promise<LightningOperation>
  inspectClose: (scope: LightningScope, channelId: string) => Promise<CloseChannelReview>
  /** Closes the channel; `toWallet` then moves what it gave back to the wallet. */
  closeChannel: (scope: LightningScope, input: CloseChannelInput) => Promise<LightningOperation>
  /** A wallet send to the node as it would go, quoted at each fee speed. */
  inspectTopUp: (scope: LightningScope, input: NodeMoveInput) => Promise<TransferReview>
  /** Wallet → node. */
  topUp: (scope: LightningScope, input: MoveOperationInput) => Promise<LightningOperation>
  inspectWithdraw: (scope: LightningScope, input: NodeMoveInput) => Promise<WithdrawReview>
  /** Node → wallet. */
  withdraw: (scope: LightningScope, input: MoveOperationInput) => Promise<LightningOperation>
  /** The node's native money → its fee balance. */
  topUpFeeBalance: (
    scope: LightningScope,
    input: FeeBalanceTopUpInput,
  ) => Promise<LightningOperation>
  /** Tries a stopped operation's failed step again, once nothing shows it went out before. */
  retry: (scope: LightningScope, operationId: string) => Promise<LightningOperation>
  /** Gives up a stopped opening: its money goes from the node back to the wallet. */
  returnToWallet: (scope: LightningScope, operationId: string) => Promise<LightningOperation>
}

/** Starts a timer and returns its cancel function. */
export type OperationTimer = (callback: () => void, ms: number) => () => void

export type LightningOperationsDependencies = {
  clock: Clock
  events: Pick<WalletEvents, 'on'>
  logger: Logger
  records: LightningOperationRecords
  timer?: OperationTimer
  /** Tells the app the scope's Lightning changed. */
  changed: (scope: LightningScope) => void
  /** The node paid the account's wallet: its balance on chain is to be read again. */
  outdateBalance: (scope: LightningScope) => void
  /** Runs node and wallet moves of the scope one at a time. */
  serially: <T>(scope: LightningScope, task: () => Promise<T>) => Promise<T>
  /** Reads the scope's node. */
  withNode: <T>(
    scope: LightningScope,
    run: (node: LightningNode, context: ScopeContext, providerNodeId: string) => Promise<T>,
  ) => Promise<T>
  /** The running node, its connection kept open until `run` settles. */
  withMovingNode: <T>(
    scope: LightningScope,
    run: (node: LightningNode, context: ScopeContext, providerNodeId: string) => Promise<T>,
  ) => Promise<T>
  labelMove: (context: ScopeContext, txid: string, action: LightningWalletAction) => Promise<void>
  storeBackup: (scope: LightningScope, node: LightningNode) => Promise<void>
}

/** Liquid's blocks come every minute; a step waits for one or two. */
const RESUME_MS = 10_000
/** How long a lost answer's transaction may take to show on the node before it counts as unsent. */
const LOST_ANSWER_MS = 2 * 60_000
/** Money a step counts on and nobody sees coming: after this, the node decides. */
const FUNDS_WAIT_MS = 10 * 60_000
/** An unconfirmed wallet send is broadcast again, in case the network dropped it. */
const REBROADCAST_MS = 10 * 60_000

const defaultTimer: OperationTimer = (callback, ms) => {
  const handle = setTimeout(callback, ms)

  return () => clearTimeout(handle)
}

const scopeOf = ({ accountGroupId, chainId }: OperationRecord): LightningScope => ({
  accountGroupId,
  chainId,
})

function operationOf(record: OperationRecord): LightningOperation {
  const { accountGroupId: _account, chainId: _chain, providerNodeId: _node, ...operation } = record

  return {
    ...operation,
    steps: operation.steps.map(({ attempt: _attempt, takesAll: _takesAll, ...step }) => step),
  }
}

const recordStep = (step: PlannedStep, takesAll = false): OperationStepRecord => ({
  ...step,
  attempt: null,
  status: 'waiting',
  takesAll,
  txid: null,
})

/** Whether the operation has moved, or may have moved, nothing yet. */
const isUntouched = ({ steps }: OperationRecord) =>
  steps.every(({ attempt, txid }) => attempt === null && txid === null)

const codeOf = (error: unknown): LightningErrorCode =>
  isLightningError(error) ? error.code : 'provider'

/**
 * What running operations are about to take from the node, per provider asset, less what they
 * have still to bring there.
 */
function committedOf(
  records: readonly OperationRecord[],
  ids: LightningAssetIds,
  funds: NodeFunds,
): ReadonlyMap<string, bigint> {
  const landed = new Set(funds.outputs.map(({ txid }) => txid))
  const committed = new Map<string, bigint>()

  for (const { amount: operationAmount, steps } of records) {
    const perAsset = new Map<string, bigint>()

    for (const { amount, assetId, from, kind, status, txid } of steps) {
      const providerAssetId = ids.toProvider(assetId)
      const value = BigInt(amount ?? operationAmount)
      const add = (change: bigint) =>
        perAsset.set(providerAssetId, (perAsset.get(providerAssetId) ?? 0n) + change)

      if (kind === 'top-up' || kind === 'close') {
        const isOnItsWay = status === 'waiting' || (status === 'sent' && !landed.has(txid ?? ''))

        if (isOnItsWay) add(-value)
      } else if (from !== 'wallet' && status === 'waiting') {
        add(value)
      }
    }

    for (const [providerAssetId, value] of perAsset) {
      if (value > 0n) {
        committed.set(providerAssetId, (committed.get(providerAssetId) ?? 0n) + value)
      }
    }
  }

  return committed
}

export function createLightningOperations({
  changed,
  clock,
  events,
  labelMove,
  logger,
  outdateBalance,
  records,
  serially,
  storeBackup,
  timer = defaultTimer,
  withMovingNode,
  withNode,
}: LightningOperationsDependencies): {
  operations: LightningOperations
  /**
   * Carries every running operation on, now and until each is done or stopped. Resolves once
   * this first pass is over.
   */
  resume: () => Promise<void>
  /** Stops carrying operations on (lock, app background); a step under way finishes. */
  pause: () => void
  removeAccount: (accountGroupId: AccountGroupId) => Promise<void>
} {
  const log = logger.child({ part: 'operations' })
  let isPaused = true
  let cancelTimer: (() => void) | null = null
  let resuming: Promise<void> | null = null

  const recorded = async ({ accountGroupId, chainId }: LightningScope) =>
    (await records.all()).filter(
      record => record.accountGroupId === accountGroupId && record.chainId === chainId,
    )

  const save = async (
    record: OperationRecord,
    change: Partial<OperationRecord>,
  ): Promise<OperationRecord> => {
    const next = { ...record, ...change, updatedAt: clock.now() }

    await records.put(next)
    changed(scopeOf(next))

    return next
  }

  const saveStep = (
    record: OperationRecord,
    index: number,
    change: Partial<OperationStepRecord>,
    also: Partial<OperationRecord> = {},
  ): Promise<OperationRecord> =>
    save(record, {
      ...also,
      steps: record.steps.map((step, at) => (at === index ? { ...step, ...change } : step)),
    })

  const stop = (record: OperationRecord, index: number, stopCode: LightningErrorCode) =>
    saveStep(record, index, { status: 'failed' }, { status: 'stopped', stopCode })

  const markSent = async (
    { context, node }: StepRun,
    record: OperationRecord,
    index: number,
    { channelId, txid }: { channelId?: string; txid: string | null },
  ): Promise<OperationRecord> => {
    const { kind } = record.steps[index]!
    const next = await saveStep(
      record,
      index,
      { status: 'sent', txid },
      channelId === undefined ? {} : { channelId },
    )

    if (txid !== null && (kind === 'top-up' || kind === 'withdraw')) {
      await labelMove(context, txid, kind)
    }
    if (kind === 'open' || kind === 'close') await storeBackup(scopeOf(record), node)
    if (kind === 'withdraw') outdateBalance(scopeOf(record))

    return next
  }

  /** Makes the step's money call; null while its outcome is unknown. */
  const send = async (
    run: StepRun,
    record: OperationRecord,
    index: number,
  ): Promise<OperationRecord | null> => {
    const step = record.steps[index]!
    let kept = record

    try {
      const sent = await sendStep(run, record, step, async attempt => {
        kept = await saveStep(kept, index, {
          attempt: { address: null, at: clock.now(), before: [], signed: null, ...attempt },
          txid: attempt.signed?.txid ?? null,
        })
      })

      return await markSent(run, kept, index, sent)
    } catch (error) {
      if (kept.steps[index]!.attempt === null) throw error

      if (mayHaveSent(run, step, error)) {
        log.warn('A step’s answer was lost; looking for it next', { error, kind: step.kind })

        return null
      }

      // It went nowhere: the step may start over.
      await saveStep(kept, index, { attempt: null, txid: null })

      throw error
    }
  }

  /** Finds the attempt whose answer was lost; null while it may still show up. */
  const recover = async (
    run: StepRun,
    record: OperationRecord,
    index: number,
    attempt: StepAttempt,
  ): Promise<OperationRecord | null> => {
    const step = record.steps[index]!

    try {
      const sent = await findSent(run, record, step, attempt)

      if (sent) return await markSent(run, record, index, sent)
    } catch (error) {
      if (!attempt.signed || run.context.wallet.sendMayHaveBroadcast(error)) throw error

      // The network refuses the signed transaction: it can never go out.
      const cleared = await saveStep(record, index, { attempt: null, txid: null })

      return stop(cleared, index, codeOf(error))
    }

    // The attempt stays: trying again looks for it once more.
    return clock.now() - attempt.at < LOST_ANSWER_MS ? null : stop(record, index, 'transport')
  }

  /** Follows a sent step; null until the network finished it. */
  const settle = async (
    run: StepRun,
    record: OperationRecord,
    index: number,
  ): Promise<OperationRecord | null> => {
    const step = record.steps[index]!

    if (await isSettled(run, record, step)) {
      const isLast = index === record.steps.length - 1

      // Sent, the network may not have shown it to the wallet yet; confirmed, it does.
      if (step.kind === 'withdraw') outdateBalance(scopeOf(record))

      return saveStep(
        record,
        index,
        { attempt: null, status: 'done' },
        isLast ? { status: 'done' } : {},
      )
    }

    const { attempt } = step

    if (attempt?.signed && clock.now() - attempt.at >= REBROADCAST_MS) {
      try {
        await run.context.wallet.broadcast(attempt.signed)
      } catch (error) {
        if (run.context.wallet.sendMayHaveBroadcast(error)) throw error

        const cleared = await saveStep(record, index, { attempt: null, txid: null })

        return stop(cleared, index, codeOf(error))
      }

      await saveStep(record, index, { attempt: { ...attempt, at: clock.now() } })
    }

    return null
  }

  /** Takes the operation one stage on; null when it has to wait. */
  const carry = async (run: StepRun, record: OperationRecord): Promise<OperationRecord | null> => {
    const index = record.steps.findIndex(({ status }) => status === 'waiting' || status === 'sent')
    const step = record.steps[index]

    if (!step) return save(record, { status: 'done' })
    if (step.status === 'sent') return settle(run, record, index)
    if (step.attempt) return recover(run, record, index, step.attempt)

    if (step.amount === null) {
      const close = record.steps.find(({ kind }) => kind === 'close')!
      const amount = await returnedAmount(run, close)

      // Nothing above the node's reserve and the fee: there is nothing to move.
      return saveStep(record, index, { amount, ...(amount === '0' && { status: 'done' }) })
    }

    if (!(await hasFunds(run, step)) && clock.now() - record.updatedAt < FUNDS_WAIT_MS) {
      return null
    }

    return send(run, record, index)
  }

  /**
   * Takes the operation as far as it goes now. A failure that passes on its own (the node out of
   * reach or waking) rejects and leaves it running; any other stops it. `isStarting`: a first
   * step that moved nothing drops the operation and rejects.
   */
  const advance = (
    scope: LightningScope,
    id: string,
    { isStarting = false }: { isStarting?: boolean } = {},
  ): Promise<OperationRecord | null> =>
    withMovingNode(scope, async (node, context, providerNodeId) => {
      const run = { context, node }
      let record = await records.find(id)

      while (record?.status === 'running') {
        const index = record.steps.findIndex(({ status }) => status !== 'done')

        if (record.providerNodeId !== providerNodeId) return stop(record, index, 'not-found')

        try {
          const next = await carry(run, record)

          if (!next) break

          record = next
        } catch (error) {
          const latest: OperationRecord | null = await records.find(id)

          if (!latest) return null

          if (isStarting && isUntouched(latest)) {
            await records.remove(id)
            changed(scope)

            throw error
          }

          if (isProviderOutcomeUnknown(error)) throw error

          log.warn('A Lightning operation stopped', { error, kind: latest.kind })

          return stop(latest, index, codeOf(error))
        }
      }

      return records.find(id)
    })

  const schedule = (): void => {
    if (isPaused) return

    cancelTimer?.()
    cancelTimer = timer(() => {
      cancelTimer = null
      void resumeAll()
    }, RESUME_MS)
  }

  /** One pass over every running operation; schedules the next while any is left. */
  const resumeAll = (): Promise<void> => {
    if (isPaused) return Promise.resolve()

    cancelTimer?.()
    cancelTimer = null
    resuming ??= (async () => {
      try {
        for (const record of await records.all()) {
          if (record.status !== 'running') continue
          if (isPaused) return

          const scope = scopeOf(record)

          try {
            await serially(scope, () => advance(scope, record.id))
          } catch (error) {
            log.warn('A Lightning operation waits', { error, kind: record.kind })
          }
        }

        if ((await records.all()).some(({ status }) => status === 'running')) schedule()
      } catch (error) {
        // Locked meanwhile: the unlock resumes.
        log.warn('Reading the Lightning operations failed', { error })
      } finally {
        resuming = null
      }
    })()

    return resuming
  }

  // The node changed under an operation (enabled, a payment, a claim): it may go on. A pass
  // under way covers its own announcements.
  events.on('lightningChanged', () => {
    if (!resuming && cancelTimer) void resumeAll()
  })

  type NewOperation = Pick<OperationRecord, 'kind' | 'assetId' | 'amount' | 'channelId' | 'steps'>

  /** Keeps a new operation and takes its first step; a repeated id returns the operation it named. */
  const start = async (
    scope: LightningScope,
    id: string,
    plan: (node: LightningNode, context: ScopeContext) => Promise<NewOperation>,
  ): Promise<LightningOperation> => {
    if (!id) throw new LightningError('invalid-request', 'Missing operation id')

    const record = await serially(scope, async () => {
      const known = await records.find(id)

      if (known) return known

      await withMovingNode(scope, async (node, context, providerNodeId) => {
        const now = clock.now()

        await records.put({
          ...scope,
          ...(await plan(node, context)),
          createdAt: now,
          id,
          providerNodeId,
          status: 'running',
          stopCode: null,
          updatedAt: now,
        })
      })
      changed(scope)

      try {
        return await advance(scope, id, { isStarting: true })
      } catch (error) {
        const kept = await records.find(id)

        // Dropped: nothing moved. Else it is on its way and goes on by itself.
        if (!kept) throw error

        return kept
      }
    })

    schedule()

    if (!record) throw new LightningError('not-found', 'The operation is gone.')

    return operationOf(record)
  }

  /** The node's money with what other operations of the scope are about to move left out. */
  const readMoney = async (
    scope: LightningScope,
    node: LightningNode,
    ids: LightningAssetIds,
  ): Promise<NodeMoney> => {
    const running = (await recorded(scope)).filter(({ status }) => status === 'running')

    return readNodeMoney(node, ids, funds => committedOf(running, ids, funds))
  }

  /** The quote needs an address of the node's kind, not a new one of the node's each time. */
  const quoteTopUp = async (context: ScopeContext, input: NodeMoveInput): Promise<TransferReview> =>
    context.wallet.inspectSend({
      ...walletTransferOf(context, input),
      recipientAddress: await context.wallet.receiveAddress(),
    })

  /** The wallet's fee for a send of the step to the node, in msat; null when it has no quote. */
  const walletFee = async (
    context: ScopeContext,
    { amount, assetId }: PlannedStep,
  ): Promise<string | null> => {
    try {
      const { quotes } = await quoteTopUp(context, { amount: amount!, assetId })
      const fee = quotes.find(({ speed }) => speed === DEFAULT_FEE_SPEED)?.fee

      return fee === undefined ? null : `${fee}000`
    } catch (error) {
      // Most often the wallet holds less than this; the plan stands without its fee.
      log.info('No quote for a top-up', { error })

      return null
    }
  }

  const planOpening = (
    scope: LightningScope,
    node: LightningNode,
    context: ScopeContext,
    input: Omit<OpenChannelInput, 'operationId'>,
  ) => {
    baseUnitsOf(context, input.amount)

    const ids = context.assetIds()

    return readMoney(scope, node, ids).then(money => planOpenChannel(ids, money, input))
  }

  const operations: LightningOperations = {
    list: async scope =>
      (await recorded(scope))
        .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1))
        .map(operationOf),

    planOpenChannel: (scope, input) =>
      withNode(scope, async (node, context) => {
        const plan = await planOpening(scope, node, context, input)
        const steps = await Promise.all(
          plan.steps.map(async step => {
            const isFromWallet = step.kind === 'top-up' || step.from === 'wallet'

            return isFromWallet ? { ...step, fee: await walletFee(context, step) } : step
          }),
        )
        const fees = steps.map(({ fee }) => fee)

        return {
          amount: input.amount,
          assetId: input.assetId,
          fee: fees.includes(null)
            ? null
            : fees.reduce((total, fee) => total + BigInt(fee!), 0n).toString(),
          feeBalance: plan.feeBalance,
          free: plan.free.toString(),
          fromNode: plan.fromNode.toString(),
          fromWallet: plan.fromWallet.toString(),
          reserve: plan.reserve.toString(),
          steps,
          ...node.estimateChannel({
            amount: input.amount,
            providerAssetId: context.assetIds().toProvider(input.assetId),
          }),
        }
      }),

    openChannel: (scope, { operationId, ...input }) =>
      start(scope, operationId, async (node, context) => {
        // Read before any money moves to the node for it.
        if (!(await node.swapService())) {
          throw new LightningError('not-found', 'The service has no swap node to open with.')
        }

        const { steps } = await planOpening(scope, node, context, input)

        return {
          ...input,
          channelId: null,
          kind: 'open-channel',
          steps: steps.map(step => recordStep(step)),
        }
      }),

    inspectClose: (scope, channelId) =>
      withNode(scope, async (node, context) => {
        const ids = context.assetIds()
        const [channels, money] = await Promise.all([node.channels(), readMoney(scope, node, ids)])
        const channel = channels.find(({ id }) => id === channelId)

        if (!channel) throw new LightningError('not-found', 'No such channel.')

        const assetId = ids.toWallet(channel.providerAssetId)
        const steps = planWithdraw(ids, money, { amount: null, assetId })

        return {
          fee: money.native.fees?.close ?? null,
          feeBalanceTopUp: planSendFeeBalance(ids, money, assetId),
          withdrawFee: steps.at(-1)!.fee,
        }
      }),

    closeChannel: (scope, { channelId, operationId, toWallet }) =>
      start(scope, operationId, async (node, context) => {
        const ids = context.assetIds()
        const channel = (await node.channels()).find(({ id }) => id === channelId)

        if (!channel) throw new LightningError('not-found', 'No such channel.')

        if (channel.state === 'closing' || channel.state === 'closed') {
          throw new LightningError('invalid-state', 'The channel is closing already.')
        }

        const assetId = ids.toWallet(channel.providerAssetId)
        const money = await readMoney(scope, node, ids)
        const close: PlannedStep = {
          amount: channel.ours,
          assetId,
          fee: money.native.fees?.close ?? null,
          from: null,
          kind: 'close',
        }

        return {
          amount: channel.ours,
          assetId,
          channelId,
          kind: 'close-channel',
          steps: [
            close,
            ...(toWallet ? planWithdraw(ids, money, { amount: null, assetId }) : []),
          ].map(step => recordStep(step)),
        }
      }),

    inspectTopUp: (scope, input) =>
      withNode(scope, async (_node, context) => quoteTopUp(context, input)),

    topUp: (scope, { amount, assetId, operationId }) =>
      start(scope, operationId, async (_node, context) => {
        const takesAll = typeof amount !== 'string'
        const moved = takesAll
          ? `${(await quoteTopUp(context, { amount, assetId })).amount}000`
          : amount

        baseUnitsOf(context, moved)

        return {
          amount: moved,
          assetId,
          channelId: null,
          kind: 'top-up',
          steps: [
            recordStep({ amount: moved, assetId, fee: null, from: null, kind: 'top-up' }, takesAll),
          ],
        }
      }),

    inspectWithdraw: (scope, { amount, assetId }) =>
      withNode(scope, async (node, context) => {
        if (typeof amount === 'string') baseUnitsOf(context, amount)

        const ids = context.assetIds()
        const isNative = assetId === ids.native
        const money = await readMoney(scope, node, ids)
        const providerAssetId = ids.toProvider(assetId)
        const steps = planWithdraw(ids, money, { amount: null, assetId })

        return {
          assetId,
          available: onNodeOf(money.funds, providerAssetId).confirmed.toString(),
          fee: steps.at(-1)!.fee,
          feeBalance: isNative ? null : money.funds.feeBalance,
          feeBalanceTopUp: planSendFeeBalance(ids, money, assetId),
          free: (isNative ? money.nativeFree : money.uncommitted(providerAssetId)).toString(),
          reserve: isNative && money.native.held > 0n ? money.native.held.toString() : null,
        }
      }),

    withdraw: (scope, { amount, assetId, operationId }) =>
      start(scope, operationId, async (node, context) => {
        if (typeof amount === 'string') baseUnitsOf(context, amount)

        const ids = context.assetIds()
        const money = await readMoney(scope, node, ids)
        const free =
          assetId === ids.native ? money.nativeFree : money.uncommitted(ids.toProvider(assetId))
        const moved = typeof amount === 'string' ? amount : free.toString()

        if (free === 0n || BigInt(moved) > free) {
          throw new LightningError('invalid-state', 'The node has less than this to move.')
        }

        return {
          amount: moved,
          assetId,
          channelId: null,
          kind: 'withdraw',
          steps: planWithdraw(ids, money, { amount: moved, assetId }).map(step =>
            // All of it leaves exactly the reserve, whatever the fee turns out to be, unless
            // another operation counts on a part.
            recordStep(
              step,
              step.kind === 'withdraw' &&
                typeof amount !== 'string' &&
                money.uncommitted(ids.toProvider(assetId)) ===
                  onNodeOf(money.funds, ids.toProvider(assetId)).all,
            ),
          ),
        }
      }),

    topUpFeeBalance: (scope, { amount, operationId }) =>
      start(scope, operationId, async (node, context) => {
        baseUnitsOf(context, amount)

        const ids = context.assetIds()
        const { nativeFree, native, sendFee } = await readMoney(scope, node, ids)

        if (BigInt(amount) > nativeFree) {
          throw new LightningError('invalid-state', 'The node has less than this to move.')
        }

        return {
          amount,
          assetId: ids.native,
          channelId: null,
          kind: 'fee-balance',
          steps: [
            recordStep({
              amount,
              assetId: ids.native,
              fee: native.fees && sendFee.toString(),
              from: 'node',
              kind: 'fee-balance',
            }),
          ],
        }
      }),

    retry: (scope, operationId) => revive(scope, operationId, (_run, record) => record),

    returnToWallet: (scope, operationId) =>
      revive(scope, operationId, async ({ context, node }, record) => {
        const failed = record.steps.findIndex(({ status }) => status === 'waiting')

        if (record.kind !== 'open-channel' || record.steps[failed]?.kind === 'top-up') {
          throw new LightningError('invalid-state', 'The operation has no money on the node.')
        }

        const ids = context.assetIds()
        const { amount, assetId } = record
        const money = await readMoney(scope, node, ids)
        const free =
          assetId === ids.native ? money.nativeFree : money.uncommitted(ids.toProvider(assetId))

        if (free === 0n) {
          throw new LightningError('invalid-state', 'The node has nothing to move.')
        }

        const back = BigInt(amount) < free ? amount : free.toString()

        return {
          ...record,
          steps: [
            ...record.steps
              .slice(0, failed + 1)
              .map((step, at) => (at === failed ? { ...step, status: 'failed' as const } : step)),
            ...planWithdraw(ids, money, { amount: back, assetId }).map(step => recordStep(step)),
          ],
        }
      }),
  }

  /**
   * Sets a stopped operation going again as `change` leaves it. Its failed step starts over, or
   * goes on when the transaction whose answer was lost turns up.
   */
  async function revive(
    scope: LightningScope,
    id: string,
    change: (run: StepRun, record: OperationRecord) => OperationRecord | Promise<OperationRecord>,
  ): Promise<LightningOperation> {
    const record = await serially(scope, async () => {
      await withMovingNode(scope, async (node, context) => {
        const run = { context, node }
        const stopped = await records.find(id)

        if (stopped?.status !== 'stopped') {
          throw new LightningError('invalid-state', 'Only a stopped operation can go on again.')
        }

        const index = stopped.steps.findIndex(({ status }) => status === 'failed')
        const step = stopped.steps[index]!
        const found = step.attempt && (await findSent(run, stopped, step, step.attempt))
        const steps = stopped.steps.map((candidate, at) =>
          at !== index
            ? candidate
            : found
              ? { ...candidate, status: 'sent' as const, txid: found.txid }
              : { ...candidate, attempt: null, status: 'waiting' as const, txid: null },
        )
        const revived: OperationRecord = {
          ...stopped,
          channelId: found?.channelId ?? stopped.channelId,
          status: 'running',
          steps,
          stopCode: null,
        }

        await save(found ? revived : await change(run, revived), {})
      })

      try {
        return await advance(scope, id)
      } catch (error) {
        // It is running again and goes on by itself once the node answers.
        log.warn('A revived Lightning operation waits', { error })

        return records.find(id)
      }
    })

    schedule()

    if (!record) throw new LightningError('not-found', 'The operation is gone.')

    return operationOf(record)
  }

  return {
    operations,
    pause() {
      isPaused = true
      cancelTimer?.()
      cancelTimer = null
    },
    removeAccount: accountGroupId => records.removeAccount(accountGroupId),
    resume() {
      isPaused = false

      return resumeAll()
    },
  }
}
