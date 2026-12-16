import type { DappRequester } from '../dapps/contract'
import type { CryptoPort } from '../ports'
import type {
  ConfirmationCompletion,
  ConfirmationDecision,
  ConfirmationOutcome,
  ConfirmationRequest,
} from '../wallet-rpc/confirmation'
import {
  WALLET_LOCKED_MESSAGE,
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcUserRejectedError,
} from '../wallet-rpc/errors'
import type { WalletSession } from '../wallet-session/types'

/** How long an entry may stay on screen unanswered. */
export const CONFIRMATION_TIMEOUT_MS = 120_000

/** How long a dapp request waits for the person to unlock the wallet. */
export const UNLOCK_WAIT_TIMEOUT_MS = 120_000

export type ActiveConfirmation =
  | { id: string; stage: 'preparing'; requester: DappRequester | null }
  | { id: string; stage: 'review'; request: ConfirmationRequest }
  /** Approved; the request's `complete()` is running. */
  | { id: string; stage: 'completing'; request: ConfirmationRequest }
  | { id: string; stage: 'outcome'; request: ConfirmationRequest; outcome: ConfirmationOutcome }

/** The confirmation the app shows: one entry at a time, as an external store. */
export type Confirmations = {
  /** The entry on screen, or null. Same object until something changes (useSyncExternalStore-safe). */
  getActive(): ActiveConfirmation | null
  /**
   * The dapps whose requests wait for an unlock, one entry per waiting request. Same array until
   * something changes (useSyncExternalStore-safe).
   */
  getAwaitingUnlock(): readonly DappRequester[]
  /** Called when the active entry or the unlock waits change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void
  /** Answers the review on screen; ignored for another id or another stage. */
  respond(id: string, decision: ConfirmationDecision): void
  /** Rejects a preparing/review entry, or closes an outcome; ignored while completing. */
  dismiss(id: string): void
}

/** What the wallet's request handling uses to ask the person. */
export type ConfirmationQueue = {
  /** The store the app renders. */
  confirmations: Confirmations
  /**
   * Queues `request` (or the request once it resolves) and resolves the person's decision. With
   * `complete`, an approval runs it and the outcome (receipt or error) is shown before the next
   * entry; a failing `complete` rejects. `requester` names the dapp while the request is prepared.
   * While the wallet is locked, resolves rejected at once without showing anything. An aborted
   * `signal` withdraws the entry and resolves it rejected.
   */
  confirm: <TResult = unknown>(
    request: ConfirmationRequest | Promise<ConfirmationRequest>,
    complete?: ConfirmationCompletion,
    requester?: DappRequester,
    signal?: AbortSignal,
  ) => Promise<ConfirmationDecision<TResult>>
  /**
   * Resolves at once when unlocked, else on the next unlock; rejects with 4100 after
   * `UNLOCK_WAIT_TIMEOUT_MS`, and with 4001 when `signal` aborts. A wait for a `requester` is
   * listed by `getAwaitingUnlock` while it lasts; one with no requester is not.
   */
  waitForUnlock: (requester: DappRequester | null, signal?: AbortSignal) => Promise<void>
  /**
   * Settles every queued and active entry as rejected and closes an outcome on screen; runs on
   * every lock. A completion already running still shows its outcome once it settles.
   */
  cancelAll: () => void
}

/** Starts a timer and returns its cancel function. */
export type ConfirmationTimer = (callback: () => void, ms: number) => () => void

export type ConfirmationQueueDependencies = {
  crypto: Pick<CryptoPort, 'randomUUID'>
  /** Whether the unlocked wallet state is loaded. */
  isUnlocked: () => boolean
  session: Pick<WalletSession, 'onLocked' | 'onUnlocked' | 'touchActivity'>
  timer?: ConfirmationTimer
  timeoutMs?: number
  unlockTimeoutMs?: number
}

type Deferred<T> = {
  promise: Promise<T>
  reject: (error: unknown) => void
  resolve: (value: T) => void
}

type Entry = {
  closeOutcome?: () => void
  completes: boolean
  decision: Deferred<ConfirmationDecision>
  fail: (error: unknown) => void
  id: string
  outcome: Deferred<ConfirmationOutcome>
  request: Promise<ConfirmationRequest>
  requester: DappRequester | null
  settle: (decision: ConfirmationDecision) => void
  settled: boolean
}

const REJECTED: ConfirmationDecision = { approved: false }

const defaultTimer: ConfirmationTimer = (callback, ms) => {
  const handle = setTimeout(callback, ms)

  return () => clearTimeout(handle)
}

export function createConfirmationQueue({
  crypto,
  isUnlocked,
  session,
  timer = defaultTimer,
  timeoutMs = CONFIRMATION_TIMEOUT_MS,
  unlockTimeoutMs = UNLOCK_WAIT_TIMEOUT_MS,
}: ConfirmationQueueDependencies): ConfirmationQueue {
  const listeners = new Set<() => void>()
  const pending: Entry[] = []
  let running: Entry | null = null
  let active: ActiveConfirmation | null = null
  const unlockWaits = new Map<string, DappRequester>()
  let awaitingUnlock: readonly DappRequester[] = []

  const changed = (): void => {
    for (const listener of [...listeners]) listener()
  }

  const show = (next: ActiveConfirmation | null): void => {
    active = next
    changed()
  }

  const setUnlockWait = (id: string, requester: DappRequester | null): void => {
    if (requester) unlockWaits.set(id, requester)
    else unlockWaits.delete(id)

    awaitingUnlock = [...unlockWaits.values()]
    changed()
  }

  const showOutcome = (
    entry: Entry,
    request: ConfirmationRequest,
    outcome: ConfirmationOutcome,
  ): Promise<void> => {
    const closed = createDeferred<void>()

    entry.closeOutcome = () => closed.resolve()
    show({ id: entry.id, outcome, request, stage: 'outcome' })

    return closed.promise
  }

  const present = async (entry: Entry): Promise<void> => {
    if (entry.settled) return

    // The clock runs while the review is prepared too, so a review that never returns cannot
    // hold up the approvals queued after it.
    const cancelTimeout = timer(() => entry.settle(REJECTED), timeoutMs)

    try {
      show({ id: entry.id, requester: entry.requester, stage: 'preparing' })

      let request: ConfirmationRequest | undefined

      try {
        request = await Promise.race([entry.request, entry.decision.promise.then(() => undefined)])
      } catch (error) {
        entry.fail(error)
        await showOutcome(
          entry,
          { requester: entry.requester ?? undefined, title: 'The request failed.' },
          failureOf(error),
        )

        return
      }

      if (request === undefined || entry.settled) return

      const shown: ConfirmationRequest = entry.completes ? { ...request, completes: true } : request

      show({ id: entry.id, request: shown, stage: 'review' })

      const decision = await entry.decision.promise

      cancelTimeout()

      if (!decision.approved || !entry.completes) return

      show({ id: entry.id, request: shown, stage: 'completing' })

      const outcome = await entry.outcome.promise

      // Shown even after a lock, so the person sees what an approved request did once unlocked.
      await showOutcome(entry, shown, outcome)
    } catch (error) {
      entry.fail(error)
    } finally {
      cancelTimeout()
    }
  }

  const pump = (): void => {
    if (running) return

    const next = pending.shift()

    if (!next) return

    running = next
    void present(next).finally(() => {
      running = null
      pump()
      if (!running) show(null)
    })
  }

  const enqueue = (
    request: ConfirmationRequest | Promise<ConfirmationRequest>,
    completes: boolean,
    requester: DappRequester | null,
    signal: AbortSignal | undefined,
  ): Entry => {
    const entry = createEntry(crypto.randomUUID(), Promise.resolve(request), completes, requester)

    entry.request.catch(() => undefined)

    // Nobody can answer while locked, and a lock has already rejected everything queued.
    if (!isUnlocked() || signal?.aborted) {
      entry.settle(REJECTED)

      return entry
    }

    if (signal) {
      const withdraw = (): void => {
        const queued = pending.indexOf(entry)

        if (queued !== -1) pending.splice(queued, 1)
        entry.settle(REJECTED)
      }

      signal.addEventListener('abort', withdraw, { once: true })
      void entry.decision.promise
        .catch(() => undefined)
        .finally(() => signal.removeEventListener('abort', withdraw))
    }

    pending.push(entry)
    pump()

    return entry
  }

  const cancelAll = (): void => {
    for (const entry of pending.splice(0)) entry.settle(REJECTED)

    if (running) {
      running.settle(REJECTED)
      running.closeOutcome?.()
    }
  }

  session.onLocked(cancelAll)

  return {
    cancelAll,

    async confirm<TResult = unknown>(
      request: ConfirmationRequest | Promise<ConfirmationRequest>,
      complete?: ConfirmationCompletion,
      requester?: DappRequester,
      signal?: AbortSignal,
    ): Promise<ConfirmationDecision<TResult>> {
      const entry = enqueue(
        request,
        complete !== undefined,
        requester ?? (request instanceof Promise ? undefined : request.requester) ?? null,
        signal,
      )
      const decision = (await entry.decision.promise) as ConfirmationDecision<TResult>

      if (!decision.approved || !complete) return decision

      try {
        entry.outcome.resolve({ receipt: await complete(decision.result) })
      } catch (error) {
        entry.outcome.resolve(failureOf(error))
        throw error
      }

      return decision
    },

    confirmations: {
      dismiss: id => {
        if (!running || active?.id !== id) return

        if (active.stage === 'preparing' || active.stage === 'review') {
          session.touchActivity()
          running.settle(REJECTED)
        } else if (active.stage === 'outcome') {
          session.touchActivity()
          running.closeOutcome?.()
        }
      },

      getActive: () => active,

      getAwaitingUnlock: () => awaitingUnlock,

      respond: (id, decision) => {
        if (!running || active?.id !== id || active.stage !== 'review') return

        session.touchActivity()
        running.settle(decision)
      },

      subscribe: listener => {
        listeners.add(listener)

        return () => {
          listeners.delete(listener)
        }
      },
    },

    waitForUnlock(requester, signal) {
      if (signal?.aborted) return Promise.reject(new WalletRpcUserRejectedError())

      if (isUnlocked()) return Promise.resolve()

      const id = crypto.randomUUID()
      const unlocked = createDeferred<void>()
      const unsubscribe = session.onUnlocked(() => unlocked.resolve())
      const cancelTimeout = timer(
        () =>
          unlocked.reject(
            new WalletRpcError(
              WALLET_RPC_ERROR_CODES.UNAUTHORIZED,
              WALLET_LOCKED_MESSAGE,
              WALLET_RPC_ERROR_REASONS.UNAUTHORIZED,
            ),
          ),
        unlockTimeoutMs,
      )
      const abort = (): void => unlocked.reject(new WalletRpcUserRejectedError())

      signal?.addEventListener('abort', abort, { once: true })
      if (requester) setUnlockWait(id, requester)

      return unlocked.promise.finally(() => {
        cancelTimeout()
        unsubscribe()
        signal?.removeEventListener('abort', abort)
        if (requester) setUnlockWait(id, null)
      })
    },
  }
}

function failureOf(error: unknown): Extract<ConfirmationOutcome, { error: string }> {
  if (error instanceof WalletRpcError) return { error: error.message, reason: error.data.reason }

  return { error: error instanceof Error ? error.message : 'The request failed.' }
}

/** `Promise.withResolvers`, which Hermes lacks. */
function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })

  return { promise, reject, resolve }
}

function createEntry(
  id: string,
  request: Promise<ConfirmationRequest>,
  completes: boolean,
  requester: DappRequester | null,
): Entry {
  const decision = createDeferred<ConfirmationDecision>()
  const entry: Entry = {
    completes,
    decision,
    fail: error => {
      if (entry.settled) return
      entry.settled = true
      decision.reject(error)
    },
    id,
    outcome: createDeferred<ConfirmationOutcome>(),
    request,
    requester,
    settle: next => {
      if (entry.settled) return
      entry.settled = true
      decision.resolve(next)
    },
    settled: false,
  }

  return entry
}
