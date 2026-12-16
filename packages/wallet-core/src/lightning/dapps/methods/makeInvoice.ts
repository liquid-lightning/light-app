import { LIGHTNING_WALLET_RPC_METHODS, type LightningMakeInvoiceResult } from '@repo/wallet-rpc'
import { z } from 'zod'

import { WALLET_RPC_ERROR_REASONS, WalletRpcInvalidParamsError } from '../../../wallet-rpc/errors'
import type { LightningAsset } from '../../contract'
import {
  LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND,
  type LightningMakeInvoiceConfirmationData,
} from '../confirmation'
import { createLightningDappMethod, lightningAmountSchema, parseLightningParams } from '../context'

const METHOD = LIGHTNING_WALLET_RPC_METHODS.MAKE_INVOICE

const paramsSchema = z.object({
  amount: lightningAmountSchema.optional(),
  assetId: z.string().min(1).optional(),
  description: z.string().optional(),
  expiry: z.number().int().positive().optional(),
})

type MakeInvoiceParams = z.infer<typeof paramsSchema>

const invalid = (message: string, data?: unknown) =>
  new WalletRpcInvalidParamsError(message, data, WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST)

/**
 * An invoice of the account's node for the dapp to be paid with (NIP-47 `make_invoice`): the native
 * asset unless `assetId` names one of the node's issued assets, which then needs an amount.
 */
export const makeLightningInvoice = createLightningDappMethod<
  MakeInvoiceParams,
  { asset: LightningAsset },
  LightningMakeInvoiceResult
>({
  confirmation: ({ context, params, review }) => ({
    confirmLabel: 'Create',
    data: {
      account: context.account,
      amount: params.amount ?? null,
      assetId: review.asset.assetId,
      description: params.description ?? '',
      kind: LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND,
      network: context.network,
      scope: context.scope,
    } satisfies LightningMakeInvoiceConfirmationData,
    message: "A dapp wants an invoice to be paid to this account's Lightning node.",
    title: 'Create a Lightning invoice?',
  }),
  execute: async ({ context, params, review }) => {
    const invoice = await context.lightning.createInvoice(context.scope, {
      amount: params.amount ?? null,
      assetId: review.asset.assetId,
      description: params.description ?? '',
      ...(params.expiry !== undefined && { options: { expirySecs: params.expiry } }),
    })

    return {
      amount: invoice.amount,
      assetId: invoice.assetId,
      createdAt: invoice.createdAt,
      description: invoice.description,
      expiresAt: invoice.expiresAt,
      invoice: invoice.shareText,
      paymentHash: invoice.paymentHash,
    }
  },
  id: METHOD,
  parse: params => parseLightningParams(paramsSchema, params, METHOD),
  read: true,
  review: async ({ context, params }) => {
    const assets = await context.lightning.assets(context.scope)
    const asset = assets.find(candidate =>
      params.assetId === undefined ? candidate.isNative : candidate.assetId === params.assetId,
    )

    if (!asset) throw invalid('This node has no such asset.', { assetId: params.assetId })

    if (!asset.isNative && params.amount === undefined) {
      throw invalid('An invoice in an issued asset needs an amount.')
    }

    if (!asset.isNative && params.expiry !== undefined) {
      throw invalid('Only an invoice in the native asset takes an expiry.')
    }

    return { asset }
  },
})
