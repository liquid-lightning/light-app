import type { Logger } from '@repo/logger'

import type { TransactionReceiptData } from '../shared/TransactionReceipt'
import type { ConfirmationReceipt } from '../wallet-rpc/confirmation'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
  WalletRpcUserRejectedError,
} from '../wallet-rpc/errors'
import type { WalletRpcBaseContext } from '../wallet-rpc/types'
import type { ConfirmationPolicy } from './ConfirmationPolicy'

export type WalletMethodInput<TParams, TContext, TReview> = {
  choice?: unknown
  context: TContext
  params: TParams
  review: TReview
}

export type CreateWalletMethodInput<
  TParams,
  TContext extends WalletRpcBaseContext,
  TReview,
  TResult,
> = {
  confirmation: ConfirmationPolicy<TParams, TContext, TReview>
  execute: (input: WalletMethodInput<TParams, TContext, TReview>) => Promise<TResult> | TResult
  id: string
  parse: (params: unknown) => TParams
  /**
   * Shares data without signing or spending: only such a method may run without asking, when the
   * caller's authorization grants it.
   */
  read?: boolean
  receipt?: (
    input: WalletMethodInput<TParams, TContext, TReview> & { result: TResult },
  ) => Promise<ConfirmationReceipt> | ConfirmationReceipt
  review: (input: { context: TContext; params: TParams }) => Promise<TReview> | TReview
  spends?: boolean
}

/**
 * What one method registry shares between its methods: the logger and the spend queue. A
 * spending request waits for the spending request before it, so it is reviewed against the coins
 * that one left.
 */
export type WalletMethodRuntime = {
  logger: Logger
  spend: <T>(task: () => Promise<T>) => Promise<T>
}

export type WalletMethod<TContext extends WalletRpcBaseContext, TResult> = ((
  params: unknown,
  context: TContext,
  runtime: WalletMethodRuntime,
) => Promise<TResult>) & {
  id: string
  read: boolean
}

export function createWalletMethodRuntime(logger: Logger): WalletMethodRuntime {
  let spending: Promise<unknown> = Promise.resolve()

  return {
    logger,
    spend: task => {
      const turn = spending.then(task)

      spending = turn.catch(() => undefined)

      return turn
    },
  }
}

export function createWalletMethod<
  TParams,
  TContext extends WalletRpcBaseContext,
  TReview,
  TResult,
>({
  confirmation,
  execute,
  id,
  parse,
  read = false,
  receipt,
  review,
  spends = false,
}: CreateWalletMethodInput<TParams, TContext, TReview, TResult>): WalletMethod<TContext, TResult> {
  const run = async (
    params: unknown,
    context: TContext,
    { logger }: WalletMethodRuntime,
  ): Promise<TResult> => {
    const parsedParams = parse(params)
    const reviewing = Promise.resolve(review({ context, params: parsedParams }))
    const input = async (choice?: unknown) => ({
      choice,
      context,
      params: parsedParams,
      review: await reviewing,
    })

    // A grant never silences a method that signs or spends.
    if (read && context.authorization.isGranted(id)) return execute(await input())

    if (!context.confirm) {
      await reviewing

      throw new WalletRpcResourceUnavailableError(
        'Wallet method requires a confirmation surface.',
        undefined,
        WALLET_RPC_ERROR_REASONS.CONFIRMATION_UNAVAILABLE,
      )
    }

    let executed: TResult | undefined
    const complete =
      receipt &&
      (async (choice: unknown) => {
        const ready = await input(choice)

        executed = await execute(ready)

        // The transaction is out by now, so a receipt that fails still reports success.
        try {
          return await receipt({ ...ready, result: executed })
        } catch (error) {
          logger.warn('Could not build the receipt for a completed request', { error })

          return plainReceipt(executed)
        }
      })
    const request = reviewing.then(async reviewed => ({
      ...(await confirmation({ context, params: parsedParams, review: reviewed })),
      method: id,
      requester: context.requester,
    }))
    const decision = await context.confirm(request, complete)

    if (!decision.approved) {
      throw new WalletRpcUserRejectedError()
    }

    return complete ? (executed as TResult) : execute(await input(decision.result))
  }
  const handler = (
    params: unknown,
    context: TContext,
    runtime: WalletMethodRuntime,
  ): Promise<TResult> =>
    spends ? runtime.spend(() => run(params, context, runtime)) : run(params, context, runtime)

  return Object.assign(handler, { id, read })
}

function plainReceipt(result: unknown): TransactionReceiptData {
  const txid = (result as { txid?: unknown } | undefined)?.txid

  return {
    assets: {},
    changes: [],
    fee: 'Not available',
    network: 'the network',
    ...(typeof txid === 'string' ? { txid } : {}),
  }
}
