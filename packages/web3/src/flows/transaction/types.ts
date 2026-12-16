import type { ReadableStore } from '../../store'

export type TransactionStep = {
  title: string
  description?: string
  /** Run as soon as the step becomes current instead of waiting for `start()`. */
  autoStart?: boolean
  /** Aborted when the user cancels the flow. */
  run: (context: { signal: AbortSignal }) => Promise<void>
}

/** `pending` waits for `start()`; a `failed` step can be started again. */
export type TransactionStepStatus = 'pending' | 'running' | 'failed'

export type TransactionFlowSnapshot =
  | { status: 'idle' }
  | {
      status: 'active'
      steps: readonly TransactionStep[]
      /** Steps before this index have completed. */
      currentStep: number
      stepStatus: TransactionStepStatus
      /** Failure of the current step while `stepStatus` is `failed`. */
      error: unknown
    }

export type TransactionFlowOptions = {
  /** Observes every step failure, e.g. for incident reporting. */
  onStepError?: (error: unknown, step: TransactionStep) => void
}

export type TransactionFlow = ReadableStore<TransactionFlowSnapshot> & {
  /**
   * Shows the steps to the user and resolves after the last one succeeds.
   * Rejects with `TransactionFlowCancelledError` when the user cancels and with
   * `TransactionFlowBusyError` when another flow is active.
   */
  submit: (steps: readonly TransactionStep[]) => Promise<void>
  /** Runs the current step: the first attempt or a retry after a failure. */
  start: () => void
  cancel: () => void
}
