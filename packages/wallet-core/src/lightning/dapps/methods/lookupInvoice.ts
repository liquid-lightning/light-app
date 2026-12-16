import { LIGHTNING_WALLET_RPC_METHODS, type LightningLookupInvoiceResult } from '@repo/wallet-rpc'
import { z } from 'zod'

import { isLightningError } from '../../errors'
import { createLightningDappMethod, parseLightningParams } from '../context'

const METHOD = LIGHTNING_WALLET_RPC_METHODS.LOOKUP_INVOICE

const paramsSchema = z.object({
  paymentHash: z.string().regex(/^[0-9a-fA-F]{64}$/, 'A 32-byte hex payment hash'),
})

type LookupInvoiceParams = z.infer<typeof paramsSchema>

/**
 * An invoice the account's node issued, or else a payment it made, by payment hash (NIP-47
 * `lookup_invoice`); `lightning_not_found` when the node has neither.
 */
export const lookupLightningInvoice = createLightningDappMethod<
  LookupInvoiceParams,
  null,
  LightningLookupInvoiceResult
>({
  confirmation: ({ params }) => ({
    data: { kind: METHOD, paymentHash: params.paymentHash },
    message: "A dapp wants to read the status of a payment on this account's Lightning node.",
    title: 'Share payment status?',
  }),
  execute: async ({ context: { lightning, scope }, params }) => {
    const paymentHash = params.paymentHash.toLowerCase()

    try {
      const invoice = await lightning.invoice(scope, paymentHash)

      return {
        amount: invoice.amount,
        assetId: invoice.assetId,
        createdAt: invoice.createdAt,
        description: invoice.description,
        expiresAt: invoice.expiresAt,
        invoice: invoice.shareText,
        paidAt: invoice.paidAt,
        paymentHash: invoice.paymentHash,
        preimage: invoice.preimage,
        received: invoice.received,
        state: invoice.status,
        type: 'incoming',
      }
    } catch (error) {
      if (!isLightningError(error, 'not-found')) throw error
    }

    const payment = await lightning.payment(scope, paymentHash)

    return {
      amount: payment.amount,
      assetId: payment.assetId,
      completedAt: payment.completedAt,
      createdAt: payment.createdAt,
      description: payment.description,
      fee: payment.fee,
      paymentHash: payment.paymentHash,
      preimage: payment.preimage,
      state: payment.status,
      type: 'outgoing',
    }
  },
  id: METHOD,
  parse: params => parseLightningParams(paramsSchema, params, METHOD),
  read: true,
  review: () => null,
})
