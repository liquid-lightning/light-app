import { createStore } from '../../store'
import { TransactionFlowBusyError, TransactionFlowCancelledError } from './errors'
import type {
  TransactionFlow,
  TransactionFlowOptions,
  TransactionFlowSnapshot,
  TransactionStep,
} from './types'

type ActiveFlowSnapshot = Extract<TransactionFlowSnapshot, { status: 'active' }>

/**
 * A step-by-step transaction dialog driven through a deferred promise: the
 * caller awaits `submit`, the UI renders the snapshot and calls `start` or
 * `cancel`.
 */
export function createTransactionFlow(options: TransactionFlowOptions = {}): TransactionFlow {
  const store = createStore<TransactionFlowSnapshot>({ status: 'idle' })

  let session:
    | {
        resolve: () => void
        reject: (error: unknown) => void
        controller: AbortController
      }
    | undefined

  const getActiveSnapshot = (): ActiveFlowSnapshot | undefined => {
    const snapshot = store.getSnapshot()
    return snapshot.status === 'active' ? snapshot : undefined
  }

  const finish = () => {
    const finished = session
    session = undefined
    store.set({ status: 'idle' })
    finished?.resolve()
  }

  const enterStep = (snapshot: ActiveFlowSnapshot, index: number) => {
    store.set({
      ...snapshot,
      currentStep: index,
      stepStatus: 'pending',
      error: undefined,
    })
    if (snapshot.steps[index]?.autoStart) start()
  }

  function start() {
    const snapshot = getActiveSnapshot()
    const current = session
    if (!snapshot || !current || snapshot.stepStatus === 'running') return

    const step = snapshot.steps[snapshot.currentStep]
    if (!step) return

    store.set({ ...snapshot, stepStatus: 'running', error: undefined })

    // `Promise.try` semantics (a synchronous throw becomes a rejection)
    // without requiring Safari 18.2.
    const run = Promise.withResolvers<void>()
    try {
      run.resolve(step.run({ signal: current.controller.signal }))
    } catch (error) {
      run.reject(error)
    }

    void run.promise.then(
      () => {
        if (session !== current) return

        const nextStep = snapshot.currentStep + 1
        if (nextStep >= snapshot.steps.length) {
          finish()
          return
        }
        enterStep(snapshot, nextStep)
      },
      (error: unknown) => {
        if (session !== current) return

        options.onStepError?.(error, step)
        store.set({ ...snapshot, stepStatus: 'failed', error })
      },
    )
  }

  const submit = (steps: readonly TransactionStep[]) => {
    if (session) return Promise.reject(new TransactionFlowBusyError())

    const { promise, resolve, reject } = Promise.withResolvers<void>()
    session = { resolve, reject, controller: new AbortController() }

    if (steps.length === 0) {
      finish()
      return promise
    }

    enterStep(
      {
        status: 'active',
        steps,
        currentStep: 0,
        stepStatus: 'pending',
        error: undefined,
      },
      0,
    )
    return promise
  }

  const cancel = () => {
    const cancelled = session
    if (!cancelled) return

    const failure = getActiveSnapshot()?.error
    session = undefined
    cancelled.controller.abort()
    store.set({ status: 'idle' })
    cancelled.reject(
      new TransactionFlowCancelledError(failure === undefined ? undefined : { cause: failure }),
    )
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    submit,
    start,
    cancel,
  }
}
