import {
  type CaipRpcProvider,
  createWalletClient,
  injectedInvoke,
  type UniversalProvider,
  walletConnectInvoke,
} from '@repo/appkit-injected-adapter'
import { BIP122_NAMESPACE as LIQUID_NAMESPACE } from '@repo/wallet-rpc'

import { createAppKitConnector } from '../../../appkit/create-appkit-connector'
import type { AppKitClient } from '../../../appkit/types'
import { WalletNotConnectedError } from '../../../wallet/errors'
import type { WalletConnector } from '../../../wallet/types'
import type { LiquidSigner } from '../types'

/**
 * Default Liquid connector: the AppKit modal with `LiquidAdapter` registered
 * for the `bip122` namespace, offering WalletConnect wallets and the injected
 * extensions the adapter lists.
 */
export function createAppKitLiquidConnector({
  appKit,
}: {
  appKit: AppKitClient | Promise<AppKitClient>
}): WalletConnector<LiquidSigner> {
  return createAppKitConnector<LiquidSigner>({
    appKit,
    namespace: LIQUID_NAMESPACE,
    getSigner: loaded => {
      const provider = loaded.getProvider<CaipRpcProvider | UniversalProvider>(LIQUID_NAMESPACE)
      const network = loaded.getCaipNetwork(LIQUID_NAMESPACE)
      if (!provider || !network) {
        throw new WalletNotConnectedError(LIQUID_NAMESPACE)
      }
      // Every method is invoked within the CAIP-2 scope of the active network:
      // over WalletConnect as a plain per-chain request, over an injected
      // wallet through `wallet_invokeMethod`.
      return createWalletClient(
        loaded.getProviderType(LIQUID_NAMESPACE) === 'WALLET_CONNECT'
          ? walletConnectInvoke(provider as UniversalProvider)
          : injectedInvoke(provider as CaipRpcProvider),
        network.caipNetworkId,
      )
    },
  })
}
