import { CAIP25_METHODS } from '../../../caip25'
import type { DappMethodDescriptor } from '../../../dapps/contract'
import { LIQUID_WALLET_RPC_METHODS } from '../domain/LiquidRpc'

export const LIQUID_DAPP_FAMILY_ID = 'liquid'

/** Every method a dapp can be granted on a Liquid chain; only reads may run without asking. */
export const LIQUID_DAPP_METHODS = [
  { id: LIQUID_WALLET_RPC_METHODS.GET_ADDRESS, preApprovable: true },
  { id: LIQUID_WALLET_RPC_METHODS.GET_BALANCE, preApprovable: true },
  { id: LIQUID_WALLET_RPC_METHODS.GET_UTXOS, preApprovable: true },
  { id: LIQUID_WALLET_RPC_METHODS.GET_WALLET_DESCRIPTOR, preApprovable: true },
  { id: LIQUID_WALLET_RPC_METHODS.GET_IDENTITY_PUBLIC_KEY, preApprovable: true },
  { id: LIQUID_WALLET_RPC_METHODS.SIGN_PSET, preApprovable: false },
  { id: LIQUID_WALLET_RPC_METHODS.SEND_TRANSFER, preApprovable: false },
  { id: LIQUID_WALLET_RPC_METHODS.SIGN_MESSAGE, preApprovable: false },
  { id: LIQUID_WALLET_RPC_METHODS.SIGN_IDENTITY, preApprovable: false },
  { id: LIQUID_WALLET_RPC_METHODS.GET_IDENTITY_SHARED_KEY, preApprovable: false },
  { id: LIQUID_WALLET_RPC_METHODS.PROCESS_CONFIDENTIAL_TRANSACTION, preApprovable: false },
  { chainRequest: 'add', id: CAIP25_METHODS.addChain, preApprovable: false },
  { chainRequest: 'switch', id: CAIP25_METHODS.switchChain, preApprovable: false },
] as const satisfies readonly DappMethodDescriptor[]

export type LiquidDappMethodId = (typeof LIQUID_DAPP_METHODS)[number]['id']
