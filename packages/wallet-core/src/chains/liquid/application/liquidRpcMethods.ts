import type { AnyWalletMethod } from '../../../wallet-methods/createWalletMethodRegistry'
import type { LiquidFeeRateContext } from './feeSpeeds'
import type { LiquidRpcMethodContext } from './LiquidRpcContext'
import { getLiquidAddress } from './methods/getAddress'
import { getLiquidBalance } from './methods/getBalance'
import { getLiquidIdentityPublicKey } from './methods/getIdentityPublicKey'
import { getLiquidIdentitySharedKey } from './methods/getIdentitySharedKey'
import { getLiquidUTXOs } from './methods/getUTXOs'
import { getLiquidWalletDescriptor } from './methods/getWalletDescriptor'
import { sendLiquidTransfer } from './methods/sendTransfer'
import { signLiquidIdentity } from './methods/signIdentity'
import { signLiquidMessage } from './methods/signMessage'
import { signLiquidPset } from './methods/signPset'

/** The context the router gives every Liquid method: the RPC context plus the injected ports. */
export type LiquidRouterMethodContext = LiquidRpcMethodContext & LiquidFeeRateContext

export type LiquidRpcMethod = AnyWalletMethod<LiquidRouterMethodContext>

/**
 * The Liquid methods that need nothing beyond the router's context. A method built from its own
 * dependencies (processConfidentialTransaction) is registered through the router's
 * `additionalMethods`.
 */
export const liquidRpcMethods: readonly LiquidRpcMethod[] = [
  getLiquidAddress,
  getLiquidBalance,
  getLiquidUTXOs,
  getLiquidWalletDescriptor,
  signLiquidMessage,
  signLiquidPset,
  sendLiquidTransfer,
  getLiquidIdentityPublicKey,
  getLiquidIdentitySharedKey,
  signLiquidIdentity,
]
