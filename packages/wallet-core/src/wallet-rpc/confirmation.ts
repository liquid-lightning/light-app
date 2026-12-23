import type { ChainId } from '../chains/ChainRecord'
import type { DappRequester } from '../dapps/contract'
import type { LightningPaymentReceiptData } from '../lightning/dapps/confirmation'
import type { TransactionReceiptData } from '../shared/TransactionReceipt'
import type { WalletRpcErrorReason } from './errors'

export type ConfirmationRequest = {
  /**
   * The network the dapp's request names, whichever the wallet shows; none for the wallet's own
   * requests, nor for a connection, which asks for several.
   */
  chain?: { id: ChainId; name: string }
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

/** What an approved request that completes on screen did: a transaction, or a Lightning payment. */
export type ConfirmationReceipt = TransactionReceiptData | LightningPaymentReceiptData

/** `reason` is set when the failure is a `WalletRpcError`, so the app can word known failures itself. */
export type ConfirmationOutcome =
  | { error: string; reason?: WalletRpcErrorReason }
  | { receipt: ConfirmationReceipt }

export type ConfirmationCompletion = (choice: unknown) => Promise<ConfirmationReceipt>
