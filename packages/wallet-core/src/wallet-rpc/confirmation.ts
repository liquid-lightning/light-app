import type { DappRequester } from '../dapps/contract'
import type { TransactionReceiptData } from '../shared/TransactionReceipt'
import type { WalletRpcErrorReason } from './errors'

export type ConfirmationRequest = {
  completes?: boolean
  /** The wallet's own heading for the request; a page that knows the request's kind needs none. */
  title?: string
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

/** `reason` is set when the failure is a `WalletRpcError`, so the app can word known failures itself. */
export type ConfirmationOutcome =
  | { error: string; reason?: WalletRpcErrorReason }
  | { receipt: TransactionReceiptData }

export type ConfirmationCompletion = (choice: unknown) => Promise<TransactionReceiptData>
