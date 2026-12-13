import type { TransactionReceiptData } from '../shared/TransactionReceipt'

export type ConfirmationRequest = {
  completes?: boolean
  title: string
  message?: string
  confirmLabel?: string
  confirmPhrase?: string
  data?: unknown
  method?: string
  rejectLabel?: string
  requester?: { name?: string; origin: string }
}

export type ConfirmationDecision<TResult = unknown> = {
  approved: boolean
  result?: TResult
}

export type ConfirmationOutcome = { error: string } | { receipt: TransactionReceiptData }

export type ConfirmationCompletion = (choice: unknown) => Promise<TransactionReceiptData>
