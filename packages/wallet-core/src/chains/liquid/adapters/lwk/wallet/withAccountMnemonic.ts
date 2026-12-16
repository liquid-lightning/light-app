import type { KeySourceId } from '../../../../../accounts/account-registry/model/identifiers'
import type { KeyManagerState } from '../../../../../key-manager/types'
import type { WalletNative } from '../../../../../ports'
import type { LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { createLwkMnemonicFromSeedMaterial } from '../createLwkMnemonic'
import { createLwkNetwork } from '../createLwkNetwork'
import { getLocalRootSeedMaterial, getSeedMaterialForKeySource } from '../getLocalRootSeedMaterial'

export type AccountMnemonicRequest = {
  accountGroupIndex?: number
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  keySourceId?: KeySourceId
}

export async function withAccountMnemonic<T>(
  lwk: WalletNative,
  request: AccountMnemonicRequest,
  withMnemonic: (mnemonic: string) => Promise<T> | T,
): Promise<T> {
  const seedMaterial = request.keySourceId
    ? getSeedMaterialForKeySource(request.keyManagerState, request.keySourceId)
    : getLocalRootSeedMaterial(request.keyManagerState)
  const masterMnemonic = createLwkMnemonicFromSeedMaterial(lwk, seedMaterial)
  const accountGroupIndex = request.accountGroupIndex ?? 0
  const accountMnemonic =
    accountGroupIndex === 0
      ? masterMnemonic
      : new lwk.Signer(masterMnemonic, createLwkNetwork(lwk, request.chain)).deriveBip85Mnemonic(
          accountGroupIndex,
          12,
        )

  return withMnemonic(accountMnemonic.toString())
}
