import {
  LIGHTNING_WALLET_RPC_METHODS,
  type LightningSignMessageResult,
  type LightningVerifyMessageResult,
} from '@repo/wallet-rpc'
import { z } from 'zod'

import {
  LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND,
  type LightningSignMessageConfirmationData,
} from '../confirmation'
import { createLightningDappMethod, parseLightningParams } from '../context'

const signParamsSchema = z.object({ message: z.string() })

const verifyParamsSchema = z.object({
  message: z.string(),
  nodeId: z
    .string()
    .regex(/^[0-9a-fA-F]{66}$/, 'A 33-byte hex public key')
    .optional(),
  signature: z.string().min(1),
})

/** Signs the dapp's message with the account's node key (WebLN `signMessage`); always asks. */
export const signLightningMessage = createLightningDappMethod<
  z.infer<typeof signParamsSchema>,
  null,
  LightningSignMessageResult
>({
  confirmation: ({ context, params }) => ({
    confirmLabel: 'Sign',
    data: {
      account: context.account,
      kind: LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND,
      message: params.message,
      network: context.network,
      scope: context.scope,
    } satisfies LightningSignMessageConfirmationData,
    title: 'Sign a message with the Lightning node?',
  }),
  execute: async ({ context, params }) => ({
    message: params.message,
    signature: await context.messages.sign(context.scope, params.message),
  }),
  id: LIGHTNING_WALLET_RPC_METHODS.SIGN_MESSAGE,
  parse: params =>
    parseLightningParams(signParamsSchema, params, LIGHTNING_WALLET_RPC_METHODS.SIGN_MESSAGE),
  review: () => null,
})

/**
 * Checks a node signature of a message with the account's node (WebLN `verifyMessage`): against
 * `nodeId` when given, else valid only for a node the account's node knows.
 */
export const verifyLightningMessage = createLightningDappMethod<
  z.infer<typeof verifyParamsSchema>,
  null,
  LightningVerifyMessageResult
>({
  confirmation: () => ({
    data: { kind: LIGHTNING_WALLET_RPC_METHODS.VERIFY_MESSAGE },
    message: "A dapp wants this account's Lightning node to check a message signature.",
    title: 'Verify a message?',
  }),
  execute: async ({ context, params }) => {
    const check = await context.messages.check(context.scope, {
      message: params.message,
      pubkey: params.nodeId?.toLowerCase() ?? null,
      signature: params.signature,
    })

    return { nodeId: check.pubkey, valid: check.verified }
  },
  id: LIGHTNING_WALLET_RPC_METHODS.VERIFY_MESSAGE,
  parse: params =>
    parseLightningParams(verifyParamsSchema, params, LIGHTNING_WALLET_RPC_METHODS.VERIFY_MESSAGE),
  read: true,
  review: () => null,
})
