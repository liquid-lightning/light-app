import { getWalletClient, type Config } from '@wagmi/core'

import { createAppKitConnector } from '../../../appkit/create-appkit-connector'
import type { AppKitClient } from '../../../appkit/types'
import type { WalletConnector } from '../../../wallet/types'
import type { EvmSigner } from '../types'

/** Default EVM connector: the AppKit modal with its wagmi adapter. */
export function createAppKitEvmConnector({
  appKit,
  wagmiConfig,
}: {
  appKit: AppKitClient | Promise<AppKitClient>
  /** `wagmiAdapter.wagmiConfig` of the adapter registered in `appKit`. */
  wagmiConfig: Config | Promise<Config>
}): WalletConnector<EvmSigner> {
  return createAppKitConnector({
    appKit,
    namespace: 'eip155',
    getSigner: async () => getWalletClient(await wagmiConfig),
  })
}
