import { BIP122_NAMESPACE as LIQUID_NAMESPACE } from '@repo/wallet-rpc'

import { createWallet } from '../../wallet/create-wallet'
import type { WalletConnector } from '../../wallet/types'
import type { LiquidSigner, LiquidWallet } from './types'

/** Liquid chain logic over any set of connectors; the first one is the default. */
export function createLiquidWallet({
  connectors,
}: {
  connectors: readonly [WalletConnector<LiquidSigner>, ...WalletConnector<LiquidSigner>[]]
}): LiquidWallet {
  return createWallet({ namespace: LIQUID_NAMESPACE, connectors })
}
