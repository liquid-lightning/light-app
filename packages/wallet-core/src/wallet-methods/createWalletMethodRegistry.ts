import type { Logger } from '@repo/logger'

import { createWalletRpcDispatcher } from '../wallet-rpc/dispatcher'
import type {
  WalletRpcBaseContext,
  WalletRpcDispatcher,
  WalletRpcMethodMap,
} from '../wallet-rpc/types'
import { createWalletMethodRuntime, type WalletMethod } from './createWalletMethod'

export type AnyWalletMethod<TContext extends WalletRpcBaseContext> = WalletMethod<TContext, unknown>

export type WalletMethodRegistry<TDispatchContext> = WalletRpcDispatcher<TDispatchContext>

/** The registry owns one spend queue: spending requests serialize per registry instance. */
export function createWalletMethodRegistry<
  TDispatchContext,
  TMethodContext extends WalletRpcBaseContext,
>(
  methods: ReadonlyArray<AnyWalletMethod<TMethodContext>>,
  injectContext: (context: TDispatchContext) => TMethodContext,
  logger: Logger,
): WalletMethodRegistry<TDispatchContext> {
  const runtime = createWalletMethodRuntime(logger)
  const handlers: WalletRpcMethodMap<TDispatchContext> = {}
  const readMethods: string[] = []

  for (const method of methods) {
    if (!method.id) {
      throw new Error('A registered wallet method is missing its id.')
    }

    if (Object.hasOwn(handlers, method.id)) {
      throw new Error(`Wallet method ${method.id} is registered twice.`)
    }

    handlers[method.id] = (params, context) => method(params, injectContext(context), runtime)
    if (method.read) readMethods.push(method.id)
  }

  return createWalletRpcDispatcher<TDispatchContext>(handlers, readMethods)
}
