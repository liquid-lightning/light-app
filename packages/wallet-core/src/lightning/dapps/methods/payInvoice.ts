import { LIGHTNING_WALLET_RPC_METHODS, type LightningPayInvoiceResult } from '@repo/wallet-rpc'
import { z } from 'zod'

import {
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
} from '../../../wallet-rpc/errors'
import type { AssetId } from '../../../wallet/types'
import type { Msat, PayableRequest } from '../../contract'
import {
  LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND,
  type LightningPayInvoiceConfirmationData,
  type LightningPaymentReceiptData,
} from '../confirmation'
import { createLightningDappMethod, lightningAmountSchema, parseLightningParams } from '../context'

const METHOD = LIGHTNING_WALLET_RPC_METHODS.PAY_INVOICE

const paramsSchema = z.object({
  amount: lightningAmountSchema.optional(),
  invoice: z.string().trim().min(1),
})

type PayInvoiceParams = z.infer<typeof paramsSchema>

type PayInvoiceReview = {
  request: PayableRequest
  /** The request's asset. */
  assetId: AssetId
  /** What the request is paid. */
  amount: Msat
  /** The dapp's amount, for a request without one. */
  payAmount: Msat | undefined
}

const invalid = (message: string, data?: unknown) =>
  new WalletRpcInvalidParamsError(message, data, WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST)

/**
 * Pays the dapp's request from the account's node, Automatic: in the request's own asset, a swap
 * as the fallback (NIP-47 `pay_invoice`). Completes on screen; an outcome the node does not know
 * yet is `pending`, a failed payment an error.
 */
export const payLightningInvoice = createLightningDappMethod<
  PayInvoiceParams,
  PayInvoiceReview,
  LightningPayInvoiceResult
>({
  confirmation: ({ context, review }) => ({
    confirmLabel: 'Pay',
    data: {
      account: context.account,
      amount: review.amount,
      assetId: review.assetId,
      kind: LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND,
      network: context.network,
      request: review.request,
      scope: context.scope,
    } satisfies LightningPayInvoiceConfirmationData,
    title: 'Pay a Lightning invoice?',
  }),
  execute: async ({ context, review }) => {
    const result = await context.lightning.pay(context.scope, {
      amount: review.payAmount,
      fromAssetId: null,
      idempotencyKey: context.crypto.randomUUID(),
      request: review.request,
    })

    switch (result.status) {
      case 'complete':
        return {
          fee: result.fee,
          paymentHash: result.paymentHash,
          preimage: result.preimage,
          status: 'complete',
        }
      case 'pending':
        return { paymentHash: result.paymentHash, status: 'pending' }
      case 'failed':
        throw new WalletRpcError(
          WALLET_RPC_ERROR_CODES.APPLICATION_ERROR,
          'The payment failed.',
          WALLET_RPC_ERROR_REASONS.LIGHTNING_PAYMENT_FAILED,
          { lightningCode: result.code, paymentHash: result.paymentHash },
        )
    }
  },
  id: METHOD,
  parse: params => parseLightningParams(paramsSchema, params, METHOD),
  receipt: ({ context, result, review }): LightningPaymentReceiptData => ({
    amount: review.amount,
    assetId: review.assetId,
    fee: result.status === 'complete' ? result.fee : null,
    kind: 'lightning-payment',
    network: context.network,
    paymentHash: result.paymentHash,
    scope: context.scope,
    status: result.status,
  }),
  review: async ({ context: { lightning, scope }, params }) => {
    const input = await lightning.parsePaymentInput(scope, params.invoice)

    switch (input.kind) {
      case 'asset-invoice': {
        if (params.amount !== undefined) throw invalid('This invoice sets its own amount.')

        return {
          amount: input.amount,
          assetId: input.assetId,
          payAmount: undefined,
          request: input,
        }
      }
      case 'bolt11':
      case 'bolt12': {
        if ((input.amount === null) === (params.amount === undefined)) {
          throw invalid(
            input.amount === null
              ? 'This request needs an amount.'
              : 'This request sets its own amount.',
          )
        }

        const native = (await lightning.assets(scope)).find(asset => asset.isNative)

        if (!native) throw invalid('This node has no native asset to pay with.')

        return {
          amount: input.amount ?? params.amount!,
          assetId: native.assetId,
          payAmount: params.amount,
          request: input,
        }
      }
      case 'wrong-network':
        throw invalid('The invoice is for another network.')
      case 'address':
      case 'invalid':
      case 'unsupported':
        throw invalid('Not a Lightning request this wallet can pay.', { kind: input.kind })
    }
  },
  spends: true,
})
