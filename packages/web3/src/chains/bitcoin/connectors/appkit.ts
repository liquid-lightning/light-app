import type { BitcoinConnector } from '@reown/appkit-adapter-bitcoin'

import { createAppKitConnector } from '../../../appkit/create-appkit-connector'
import type { AppKitClient } from '../../../appkit/types'
import { WalletNotConnectedError } from '../../../wallet/errors'
import type { WalletConnector } from '../../../wallet/types'
import type { BitcoinSigner } from '../types'

/** Default Bitcoin connector: the AppKit modal with its Bitcoin adapter. */
export function createAppKitBitcoinConnector({
  appKit,
}: {
  appKit: AppKitClient | Promise<AppKitClient>
}): WalletConnector<BitcoinSigner> {
  return createAppKitConnector<BitcoinSigner>({
    appKit,
    namespace: 'bip122',
    getSigner: loaded => {
      const connector = loaded.getProvider<BitcoinConnector>('bip122')
      if (!connector) throw new WalletNotConnectedError('bip122')
      return connector
    },
  })
}
