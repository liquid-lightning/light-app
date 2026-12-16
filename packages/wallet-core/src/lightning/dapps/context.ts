import { z } from 'zod'

import type { CryptoPort } from '../../ports'
import {
  createWalletMethod,
  type CreateWalletMethodInput,
} from '../../wallet-methods/createWalletMethod'
import {
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  type WalletRpcErrorCode,
  type WalletRpcErrorReason,
  WalletRpcInvalidParamsError,
} from '../../wallet-rpc/errors'
import type { WalletRpcBaseContext } from '../../wallet-rpc/types'
import type { LightningScope } from '../contract'
import type { LightningService } from '../createLightningService'
import { isLightningError, isLightningOutcomeUnknown, type LightningErrorCode } from '../errors'

/** What a Lightning dapp request runs with: the session's default account on the chain. */
export type LightningDappDispatchContext = WalletRpcBaseContext & {
  scope: LightningScope
  /** The account's name as the person knows it. */
  account: string
  /** The chain's name as its family shows it. */
  network: string
}

/** The node-key messages the methods sign and check. */
export type LightningDappMessages = {
  sign: (scope: LightningScope, message: string) => Promise<string>
  check: (
    scope: LightningScope,
    input: { message: string; signature: string; pubkey: string | null },
  ) => Promise<{ verified: boolean; pubkey: string }>
}

export type LightningDappMethodContext = LightningDappDispatchContext & {
  crypto: Pick<CryptoPort, 'randomUUID'>
  lightning: Pick<
    LightningService,
    | 'advanced'
    | 'assets'
    | 'balances'
    | 'createInvoice'
    | 'invoice'
    | 'parsePaymentInput'
    | 'pay'
    | 'payment'
  >
  messages: LightningDappMessages
}

const RPC_ERROR_OF: Partial<
  Record<LightningErrorCode, { code: WalletRpcErrorCode; reason: WalletRpcErrorReason }>
> = {
  'invalid-request': {
    code: WALLET_RPC_ERROR_CODES.INVALID_PARAMS,
    reason: WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST,
  },
  'not-enabled': {
    code: WALLET_RPC_ERROR_CODES.RESOURCE_UNAVAILABLE,
    reason: WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_ENABLED,
  },
  'not-found': {
    code: WALLET_RPC_ERROR_CODES.RESOURCE_UNAVAILABLE,
    reason: WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_FOUND,
  },
  'payment-failed': {
    code: WALLET_RPC_ERROR_CODES.APPLICATION_ERROR,
    reason: WALLET_RPC_ERROR_REASONS.LIGHTNING_PAYMENT_FAILED,
  },
}

/** A Lightning failure as the dapp hears it; `data.lightningCode` keeps the core's code. */
export function lightningRpcError(error: unknown): unknown {
  if (!isLightningError(error)) return error

  if (isLightningOutcomeUnknown(error)) {
    return new WalletRpcError(
      WALLET_RPC_ERROR_CODES.RESOURCE_UNAVAILABLE,
      error.message,
      WALLET_RPC_ERROR_REASONS.LIGHTNING_OUTCOME_UNKNOWN,
      { lightningCode: error.code },
    )
  }

  const { code, reason } = RPC_ERROR_OF[error.code] ?? {
    code: WALLET_RPC_ERROR_CODES.RESOURCE_UNAVAILABLE,
    reason: WALLET_RPC_ERROR_REASONS.LIGHTNING_UNAVAILABLE,
  }

  return new WalletRpcError(code, error.message, reason, { lightningCode: error.code })
}

const rethrown = async <T>(run: () => Promise<T> | T): Promise<T> => {
  try {
    return await run()
  } catch (error) {
    throw lightningRpcError(error)
  }
}

/**
 * A wallet method of the Lightning dapp methods: its review and its run answer a Lightning failure
 * as a wallet RPC error, so the dapp and the confirmation's outcome both read its reason.
 */
export function createLightningDappMethod<TParams, TReview, TResult>(
  input: CreateWalletMethodInput<TParams, LightningDappMethodContext, TReview, TResult>,
) {
  return createWalletMethod<TParams, LightningDappMethodContext, TReview, TResult>({
    ...input,
    execute: methodInput => rethrown(() => input.execute(methodInput)),
    review: reviewInput => rethrown(() => input.review(reviewInput)),
  })
}

/** Parses a method's params with `schema`; absent params are `{}`. */
export function parseLightningParams<T>(schema: z.ZodType<T>, params: unknown, method: string): T {
  const parsed = schema.safeParse(params ?? {})

  if (!parsed.success) {
    throw new WalletRpcInvalidParamsError(
      `Invalid ${method} request.`,
      { issues: parsed.error.issues.map(({ message, path }) => ({ issue: message, path })) },
      WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST,
    )
  }

  return parsed.data
}

/** An amount: thousandths of the asset's base unit, a positive integer as a decimal string. */
export const lightningAmountSchema = z.string().regex(/^[1-9]\d*$/, 'A positive integer string')

/** No params: absent, an empty object or an empty array. */
export const noParamsSchema = z.union([z.object({}).strict(), z.array(z.never()).length(0)])
