import { LIGHTNING_WALLET_RPC_METHODS } from '@repo/wallet-rpc'

import { hasKind } from '../../shared/guards'
import type { AssetId } from '../../wallet/types'
import type { LightningScope, Msat, PayableRequest } from '../contract'

/**
 * What the confirmations of the Lightning dapp methods show. Each carries the request's `scope`
 * (the session's default account on the chain), so a page reads the scope's Lightning assets,
 * the chain's `network` name and the `account` name. Read methods carry only their kind: a page
 * words them from it.
 */

export const LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND = LIGHTNING_WALLET_RPC_METHODS.MAKE_INVOICE
export const LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND = LIGHTNING_WALLET_RPC_METHODS.PAY_INVOICE
export const LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND = LIGHTNING_WALLET_RPC_METHODS.SIGN_MESSAGE

type LightningConfirmationBase = {
  account: string
  network: string
  scope: LightningScope
}

/** A dapp asks the account's node for an invoice. `amount` null: any amount. */
export type LightningMakeInvoiceConfirmationData = LightningConfirmationBase & {
  kind: typeof LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND
  assetId: AssetId
  amount: Msat | null
  description: string
}

/**
 * A dapp asks the account's node to pay `request`, Automatic (the request's own asset, a swap as
 * the fallback). `amount`: what the request is paid, in `assetId` (the request's asset), the
 * dapp's amount for a request without one.
 */
export type LightningPayInvoiceConfirmationData = LightningConfirmationBase & {
  kind: typeof LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND
  request: PayableRequest
  assetId: AssetId
  amount: Msat
}

/** A dapp asks the account's node to sign `message` with the node key. */
export type LightningSignMessageConfirmationData = LightningConfirmationBase & {
  kind: typeof LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND
  message: string
}

export function isLightningMakeInvoiceConfirmationData(
  data: unknown,
): data is LightningMakeInvoiceConfirmationData {
  return hasKind(data, LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND)
}

export function isLightningPayInvoiceConfirmationData(
  data: unknown,
): data is LightningPayInvoiceConfirmationData {
  return hasKind(data, LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND)
}

export function isLightningSignMessageConfirmationData(
  data: unknown,
): data is LightningSignMessageConfirmationData {
  return hasKind(data, LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND)
}

/**
 * How an approved `lightning.payInvoice` ended: paid, or still in flight (the node tells the
 * outcome later; the account's activity shows it). A failed payment is a failure outcome.
 */
export type LightningPaymentReceiptData = {
  kind: 'lightning-payment'
  status: 'complete' | 'pending'
  network: string
  scope: LightningScope
  assetId: AssetId
  amount: Msat
  fee: Msat | null
  paymentHash: string
}

export function isLightningPaymentReceipt(
  receipt: unknown,
): receipt is LightningPaymentReceiptData {
  return hasKind(receipt, 'lightning-payment')
}
