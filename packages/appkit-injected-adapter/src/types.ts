import type { CaipNetwork } from '@reown/appkit-common'
import type { Provider, RequestArguments } from '@reown/appkit-controllers'

import type { MethodPolicy } from './policy'

/**
 * The minimal surface an injected wallet must expose on the page. `request` speaks the CAIP-25 /
 * CAIP-27 envelope; `on` is the optional EIP-1193-style event channel. Both the raw injected global
 * (e.g. `window.<wallet>`) and this package's bridged provider satisfy this type.
 */
export type RawInjectedProvider = {
  request: <T>(args: InjectedRequestArguments) => Promise<T>
  on?: (args: { event: string; listener: (payload: unknown) => void }) => () => void
}

export type InjectedRequestArguments = Omit<RequestArguments, 'params'> & {
  chainId?: string
  params?: unknown
}

export type InjectedProvider = Omit<Provider, 'request'> & {
  request: <T>(args: InjectedRequestArguments) => Promise<T>
}

export type CaipRpcProvider = {
  request: <T>(args: { method: string; params?: unknown }) => Promise<T>
}

/** Calls one wallet method on one chain, whatever carries the request. */
export type CaipInvoke = <T>(scope: string, method: string, params?: unknown) => Promise<T>

export type SignMessageContext = {
  scope: string
  /** The connected account's id, which AppKit passes as `address` when it signs on its own. */
  accountId: string | undefined
  address: string
  message: string
  invoke: CaipInvoke
}

export type ReadBalanceContext = {
  scope: string
  /** Which methods the session runs without a prompt (`true`), read with the wallet's property. */
  policy: MethodPolicy
  invoke: CaipInvoke
}

/** One injected wallet the adapter offers as a connector. */
export type InjectedWallet = {
  connector: {
    id: string
    name: string
    rdns: string
  }
  getProvider: () => RawInjectedProvider | undefined
  /** The CAIP-25 scoped property that carries the wallet's method policy. */
  methodPolicyProperty?: string
}

/**
 * AppKit keeps one adapter per namespace, so every injected wallet of a namespace is served by the
 * same adapter, one connector each, next to WalletConnect. One of them is connected at a time.
 */
export type InjectedCaipAdapterOptions = {
  namespace: string
  /** The injected extensions offered as connectors; none leaves WalletConnect alone. */
  wallets: readonly InjectedWallet[]
  methods: readonly string[]
  notifications?: readonly string[]
  networks?: readonly CaipNetwork[]
  accountType?: string
  signMessage?: (context: SignMessageContext) => Promise<{ signature: string }>
  /** The native balance in base units, or undefined when reading it would prompt the user. */
  readBalance?: (context: ReadBalanceContext) => Promise<bigint | undefined>
  providerTimeoutMs?: number
}
