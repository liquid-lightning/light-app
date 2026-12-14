import type { DappRequester } from '../dapps/contract'
import type { ConfirmationCompletion } from './confirmation'

export type WalletRpcConfirmationRequest = {
  data?: unknown
  message?: string
  confirmLabel?: string
  method?: string
  requester?: DappRequester
  title: string
}

export type WalletRpcConfirmationDecision = {
  approved: boolean
  result?: unknown
}

export type WalletRpcConfirmationHandler = (
  request: WalletRpcConfirmationRequest | Promise<WalletRpcConfirmationRequest>,
  complete?: ConfirmationCompletion,
) => Promise<WalletRpcConfirmationDecision>

export type WalletRpcAuthorization = {
  isGranted: (methodId: string) => boolean
}

export const DENY_ALL_AUTHORIZATION: WalletRpcAuthorization = { isGranted: () => false }

export type WalletRpcBaseContext = {
  authorization: WalletRpcAuthorization
  confirm?: WalletRpcConfirmationHandler
  requester?: DappRequester
}

export type WalletRpcRequest = {
  method: string
  params?: unknown
}

export type WalletRpcMethodHandler<Context> = (params: unknown, context: Context) => unknown

export type WalletRpcMethodMap<Context> = Record<string, WalletRpcMethodHandler<Context>>

export type WalletRpcDispatcher<Context> = {
  dispatch: (request: WalletRpcRequest, context: Context) => Promise<unknown>
  methods: string[]
  /** The methods that share data without signing or spending; only these may run without asking. */
  readMethods: string[]
}
