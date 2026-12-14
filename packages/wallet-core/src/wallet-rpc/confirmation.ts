import type { DappRequester } from '../dapps/contract'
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
  /** The dapp that asks; none for the wallet's own requests. */
  requester?: DappRequester
}

export type ConfirmationDecision<TResult = unknown> = {
  approved: boolean
  result?: TResult
}

export type ConfirmationOutcome = { error: string } | { receipt: TransactionReceiptData }

export type ConfirmationCompletion = (choice: unknown) => Promise<TransactionReceiptData>
