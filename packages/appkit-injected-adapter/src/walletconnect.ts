import type WalletConnectUniversalProvider from '@walletconnect/universal-provider'

import type { CaipInvoke } from './types'

export type UniversalProvider = WalletConnectUniversalProvider

/** Calls a wallet method as a plain WalletConnect request on the given chain. */
export function walletConnectInvoke(provider: UniversalProvider): CaipInvoke {
  return <T>(scope: string, method: string, params?: unknown) =>
    provider.request<T>({ method, params: params as object | undefined }, scope)
}
