import type { Http, Logger } from '../../../ports'
import {
  createWalletMethodRegistry,
  type WalletMethodRegistry,
} from '../../../wallet-methods/createWalletMethodRegistry'
import type { LiquidIdentityBackend } from './backends/LiquidIdentityBackend'
import type { LiquidWalletBackend } from './backends/LiquidWalletBackend'
import type { LiquidWalletRpcContext } from './LiquidRpcContext'
import {
  type LiquidRouterMethodContext,
  type LiquidRpcMethod,
  liquidRpcMethods,
} from './liquidRpcMethods'

export type { LiquidWalletRpcContext }

export type CreateLiquidRpcRouterDependencies = {
  /**
   * Methods built from their own dependencies, registered beside `liquidRpcMethods`. A Liquid
   * method that is not registered (processConfidentialTransaction until it lands) is rejected by
   * the dispatcher as an unsupported method and is not listed in `methods`.
   */
  additionalMethods?: readonly LiquidRpcMethod[]
  http: Http
  identityBackend: LiquidIdentityBackend
  logger: Logger
  walletBackend: LiquidWalletBackend
}

export type LiquidRpcRouter = WalletMethodRegistry<LiquidWalletRpcContext>

export function createLiquidRpcRouter({
  additionalMethods = [],
  http,
  identityBackend,
  logger,
  walletBackend,
}: CreateLiquidRpcRouterDependencies): LiquidRpcRouter {
  return createWalletMethodRegistry<LiquidWalletRpcContext, LiquidRouterMethodContext>(
    [...liquidRpcMethods, ...additionalMethods],
    context => ({ ...context, http, identityBackend, walletBackend }),
    logger,
  )
}
