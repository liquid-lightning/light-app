import type { WolletLike } from '@repo/wallet-native'

import type { LiquidUtxoSnapshot } from '../../../application/backends/LiquidWalletBackend'
import { readExplicitWalletUtxos } from './readExplicitWalletUtxos'
import { readWalletUtxos } from './readWalletUtxos'

export function readOwnedWalletUtxos(wollet: WolletLike): LiquidUtxoSnapshot[] {
  return [...readWalletUtxos(wollet), ...readExplicitWalletUtxos(wollet)]
}
