import type { WalletClient } from '@repo/appkit-injected-adapter'

import type { Wallet } from '../../wallet/types'

/**
 * What every Liquid connector provides: the wallet's CAIP-27 methods
 * (`getAddress`, `getUTXOs`, `signPset`, …) scoped to the connected network.
 */
export type LiquidSigner = WalletClient

/**
 * The snapshot's `address` is the wallet's account id: it names a descriptor
 * wallet, not a Liquid address. Read addresses with `getSigner()` →
 * `getAddress` or `getUTXOs`.
 */
export type LiquidWallet = Wallet<LiquidSigner>
