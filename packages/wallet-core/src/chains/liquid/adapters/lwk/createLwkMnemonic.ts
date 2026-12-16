import type { MnemonicLike } from '@repo/wallet-native'

import type { KeySourceId } from '../../../../accounts/account-registry/model/identifiers'
import {
  getWalletMnemonic,
  mnemonicFromSeedMaterial,
} from '../../../../key-manager/state/seed-material'
import type { KeyManagerState } from '../../../../key-manager/types'
import type { WalletNative } from '../../../../ports'

/** The LWK mnemonic of a wallet's seed material (`mnemonicFromSeedMaterial`). */
export function createLwkMnemonicFromSeedMaterial(
  lwk: WalletNative,
  seedMaterial: string,
): MnemonicLike {
  return new lwk.Mnemonic(mnemonicFromSeedMaterial(seedMaterial))
}

/** Runs `run` with the phrase of an account group's wallet; every account derives from it. */
export async function withWalletMnemonic<T>(
  wallet: { keyManagerState: KeyManagerState; keySourceId?: KeySourceId },
  run: (mnemonic: string) => Promise<T>,
): Promise<T> {
  return run(getWalletMnemonic(wallet.keyManagerState, wallet.keySourceId))
}
