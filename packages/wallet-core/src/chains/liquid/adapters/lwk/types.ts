import type { NetworkLike, SignerLike, WolletLike } from '@repo/liquid-native'

import type { LiquidNative } from '../../../../ports'
import type { LwkBlockchainClient } from './createLwkBlockchainClient'

export type LwkLiquidAccountImplementation = {
  blockchainClient: LwkBlockchainClient
  /** The LWK module the account was built with; per-account operations construct LWK values through it. */
  lwk: LiquidNative
  network: NetworkLike
  signer: SignerLike
  wollet: WolletLike
}
